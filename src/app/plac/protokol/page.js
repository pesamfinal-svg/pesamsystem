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
exports.default = PlacProtokolPage;
var react_1 = require("react");
var link_1 = require("next/link");
var navigation_1 = require("next/navigation");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
function PlacProtokolPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    // Data fetching states
    var _a = (0, react_1.useState)([]), sites = _a[0], setSites = _a[1];
    var _b = (0, react_1.useState)([]), inventory = _b[0], setInventory = _b[1];
    var _c = (0, react_1.useState)([]), availableManagers = _c[0], setAvailableManagers = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    // Form selections
    var _e = (0, react_1.useState)(""), selectedSiteId = _e[0], setSelectedSiteId = _e[1];
    var _f = (0, react_1.useState)(1), currentStep = _f[0], setCurrentStep = _f[1];
    var _g = (0, react_1.useState)("SPRZET"), step3Tab = _g[0], setStep3Tab = _g[1];
    var _h = (0, react_1.useState)("ALL"), filterTab = _h[0], setFilterTab = _h[1];
    var _j = (0, react_1.useState)(""), searchQuery = _j[0], setSearchQuery = _j[1];
    var _k = (0, react_1.useState)([]), selectedManagerUids = _k[0], setSelectedManagerUids = _k[1];
    // Checkbox selections for equipment on site
    // For UNIQUE: boolean (checked/unchecked)
    var _l = (0, react_1.useState)({}), selectedUnique = _l[0], setSelectedUnique = _l[1];
    // For BULK: quantity to return (0 means not returning)
    var _m = (0, react_1.useState)({}), selectedBulkQty = _m[0], setSelectedBulkQty = _m[1];
    // For accessories: itemId -> accessoryIndex -> isReturning
    var _o = (0, react_1.useState)({}), selectedAccessories = _o[0], setSelectedAccessories = _o[1];
    // Multi-item audio recording states (resztki budowlane)
    var _p = (0, react_1.useState)([]), residualRecordings = _p[0], setResidualRecordings = _p[1];
    var residualRecordingsRef = (0, react_1.useRef)([]);
    var _q = (0, react_1.useState)(null), currentRecBlob = _q[0], setCurrentRecBlob = _q[1];
    var _r = (0, react_1.useState)(null), currentRecUrl = _r[0], setCurrentRecUrl = _r[1];
    var _s = (0, react_1.useState)(0), currentRecSeconds = _s[0], setCurrentRecSeconds = _s[1];
    var _t = (0, react_1.useState)(false), isRecording = _t[0], setIsRecording = _t[1];
    var _u = (0, react_1.useState)(0), recordingSeconds = _u[0], setRecordingSeconds = _u[1];
    var _v = (0, react_1.useState)(null), recordingError = _v[0], setRecordingError = _v[1];
    var recordingSecondsRef = (0, react_1.useRef)(0);
    // Reguły AI dla resztek (Szefa i Magazynu - ogólne i per kategoria)
    var _w = (0, react_1.useState)(""), bossRules = _w[0], setBossRules = _w[1];
    var _x = (0, react_1.useState)(""), warehouseRules = _x[0], setWarehouseRules = _x[1];
    var _y = (0, react_1.useState)({}), bossCategoryRules = _y[0], setBossCategoryRules = _y[1];
    var _z = (0, react_1.useState)({}), warehouseCategoryRules = _z[0], setWarehouseCategoryRules = _z[1];
    // MediaRecorder refs
    var mediaRecorderRef = (0, react_1.useRef)(null);
    var mediaStreamRef = (0, react_1.useRef)(null);
    var isTransitioningRef = (0, react_1.useRef)(false);
    var audioChunksRef = (0, react_1.useRef)([]);
    var timerIntervalRef = (0, react_1.useRef)(null);
    // Photos state
    var _0 = (0, react_1.useState)([]), selectedPhotos = _0[0], setSelectedPhotos = _0[1];
    var _1 = (0, react_1.useState)([]), photoPreviews = _1[0], setPhotoPreviews = _1[1];
    var handlePhotoSelect = function (e) {
        if (!e.target.files)
            return;
        var files = Array.from(e.target.files);
        setSelectedPhotos(function (prev) { return __spreadArray(__spreadArray([], prev, true), files, true); });
        var newPreviews = files.map(function (f) { return URL.createObjectURL(f); });
        setPhotoPreviews(function (prev) { return __spreadArray(__spreadArray([], prev, true), newPreviews, true); });
    };
    var handleRemovePhoto = function (index) {
        if (photoPreviews[index]) {
            URL.revokeObjectURL(photoPreviews[index]);
        }
        setSelectedPhotos(function (prev) { return prev.filter(function (_, i) { return i !== index; }); });
        setPhotoPreviews(function (prev) { return prev.filter(function (_, i) { return i !== index; }); });
    };
    // Submission flow states
    var _2 = (0, react_1.useState)(false), isSubmitting = _2[0], setIsSubmitting = _2[1];
    var _3 = (0, react_1.useState)(""), submitStep = _3[0], setSubmitStep = _3[1];
    var _4 = (0, react_1.useState)(false), submitSuccess = _4[0], setSubmitSuccess = _4[1];
    var _5 = (0, react_1.useState)([]), transcribedResiduals = _5[0], setTranscribedResiduals = _5[1];
    // 1. Fetch sites, inventory & managers based on protocolsReturnApp permission
    (0, react_1.useEffect)(function () {
        function loadData() {
            return __awaiter(this, void 0, void 0, function () {
                var _a, sitesSnap, invSnap, rolesSnap, usersSnap, rulesSnap, rData, loadedSites, loadedInventory, rolesMap_1, loadedManagers, err_1;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            _b.trys.push([0, 2, 3, 4]);
                            setLoading(true);
                            return [4 /*yield*/, Promise.all([
                                    (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites")),
                                    (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "inventory")),
                                    (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "roles")),
                                    (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "users")),
                                    (0, firestore_1.getDoc)((0, firestore_1.doc)(config_1.db, "settings", "residual_rules")).catch(function () { return null; })
                                ])];
                        case 1:
                            _a = _b.sent(), sitesSnap = _a[0], invSnap = _a[1], rolesSnap = _a[2], usersSnap = _a[3], rulesSnap = _a[4];
                            if (rulesSnap && rulesSnap.exists && rulesSnap.exists()) {
                                rData = rulesSnap.data();
                                if (rData.bossRules)
                                    setBossRules(rData.bossRules);
                                if (rData.warehouseRules)
                                    setWarehouseRules(rData.warehouseRules);
                                if (rData.bossCategoryRules)
                                    setBossCategoryRules(rData.bossCategoryRules);
                                if (rData.warehouseCategoryRules)
                                    setWarehouseCategoryRules(rData.warehouseCategoryRules);
                            }
                            loadedSites = sitesSnap.docs
                                .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                                .filter(function (s) { return s.status !== "ZAKOŃCZONA"; })
                                .sort(function (a, b) { return a.name.localeCompare(b.name, "pl"); });
                            loadedInventory = invSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                            rolesMap_1 = {};
                            rolesSnap.docs.forEach(function (d) {
                                rolesMap_1[d.id] = d.data().permissions || {};
                            });
                            loadedManagers = usersSnap.docs
                                .map(function (d) {
                                var _a, _b;
                                var data = d.data();
                                var overrides = data.permissionOverrides || {};
                                var rolePerms = (data.roleId && rolesMap_1[data.roleId]) || {};
                                var canReturn = false;
                                if ("protocolsReturnApp" in overrides) {
                                    canReturn = !!overrides.protocolsReturnApp;
                                }
                                else if (data.roleId && rolesMap_1[data.roleId]) {
                                    canReturn = !!rolePerms.protocolsReturnApp;
                                }
                                else if (((_a = data.roleName) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes("kierownik")) || ((_b = data.role) === null || _b === void 0 ? void 0 : _b.toLowerCase().includes("kierownik"))) {
                                    canReturn = true;
                                }
                                var name = "".concat(data.firstName || "", " ").concat(data.lastName || "").trim() || data.email || "Kierownik";
                                return {
                                    uid: d.id,
                                    name: name,
                                    email: data.email,
                                    assignedSites: data.assignedSites || [],
                                    canReturn: canReturn
                                };
                            })
                                .filter(function (u) { return u.canReturn; })
                                .sort(function (a, b) { return a.name.localeCompare(b.name, "pl"); });
                            setSites(loadedSites);
                            setInventory(loadedInventory);
                            setAvailableManagers(loadedManagers);
                            return [3 /*break*/, 4];
                        case 2:
                            err_1 = _b.sent();
                            console.error("Błąd ładowania danych dla protokołu:", err_1);
                            return [3 /*break*/, 4];
                        case 3:
                            setLoading(false);
                            return [7 /*endfinally*/];
                        case 4: return [2 /*return*/];
                    }
                });
            });
        }
        loadData();
    }, []);
    var _6 = (0, react_1.useState)([]), siteIssueProtocols = _6[0], setSiteIssueProtocols = _6[1];
    // Reset selections when site is chosen i pobierz historię wydań na tę budowę, aby wyciągnąć przypisany osprzęt
    (0, react_1.useEffect)(function () {
        setSelectedManagerUids([]);
        setSelectedUnique({});
        setSelectedBulkQty({});
        setSelectedAccessories({});
        if (!selectedSiteId) {
            setSiteIssueProtocols([]);
            return;
        }
        var fetchIssueProtocols = function () { return __awaiter(_this, void 0, void 0, function () {
            var q, snap, sortedDocs, err_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.where)("destinationId", "==", selectedSiteId), (0, firestore_1.where)("type", "==", "WYDANIE"));
                        return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                    case 1:
                        snap = _a.sent();
                        sortedDocs = snap.docs
                            .map(function (d) { return (__assign({ id: d.id }, d.data())); })
                            .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
                        setSiteIssueProtocols(sortedDocs);
                        return [3 /*break*/, 3];
                    case 2:
                        err_2 = _a.sent();
                        console.error("Błąd pobierania protokołów wydania dla osprzętu:", err_2);
                        return [3 /*break*/, 3];
                    case 3: return [2 /*return*/];
                }
            });
        }); };
        fetchIssueProtocols();
    }, [selectedSiteId]);
    // Dynamiczne pobieranie osprzętu przypisanego do narzędzia z ostatniego wydania na tę budowę
    var getAccessoriesForItem = function (itemId, itemBaseAccessories) {
        var _a;
        var lastIssueProto = siteIssueProtocols.find(function (p) {
            var _a;
            return p.type === "WYDANIE" &&
                p.destinationId === selectedSiteId &&
                ((_a = p.items) === null || _a === void 0 ? void 0 : _a.some(function (i) { return i.inventoryId === itemId; }));
        });
        if (lastIssueProto) {
            var foundItem = (_a = lastIssueProto.items) === null || _a === void 0 ? void 0 : _a.find(function (i) { return i.inventoryId === itemId; });
            if ((foundItem === null || foundItem === void 0 ? void 0 : foundItem.accessories) && foundItem.accessories.length > 0) {
                return foundItem.accessories.map(function (acc) { return ({
                    name: acc.name,
                    quantity: acc.quantity || 1,
                    mustReturn: acc.mustReturn !== false
                }); });
            }
        }
        return (itemBaseAccessories || []).map(function (acc) { return ({
            name: acc.name,
            quantity: acc.quantity || 1,
            mustReturn: acc.mustReturn !== false
        }); });
    };
    // Clean up audio and photo preview URLs on unmount
    (0, react_1.useEffect)(function () {
        return function () {
            if (currentRecUrl)
                URL.revokeObjectURL(currentRecUrl);
            residualRecordings.forEach(function (r) { return URL.revokeObjectURL(r.url); });
            photoPreviews.forEach(function (p) { return URL.revokeObjectURL(p); });
            if (timerIntervalRef.current)
                clearInterval(timerIntervalRef.current);
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
                mediaRecorderRef.current.stop();
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentRecUrl, photoPreviews]);
    // Filter inventory for the selected site
    var siteEquipment = (0, react_1.useMemo)(function () {
        if (!selectedSiteId)
            return [];
        return inventory.filter(function (item) {
            var _a;
            var qtyOnSite = ((_a = item.allocations) === null || _a === void 0 ? void 0 : _a[selectedSiteId]) || 0;
            return qtyOnSite > 0;
        });
    }, [inventory, selectedSiteId]);
    var selectedSite = (0, react_1.useMemo)(function () {
        return sites.find(function (s) { return s.id === selectedSiteId; });
    }, [sites, selectedSiteId]);
    var selectedManagers = (0, react_1.useMemo)(function () {
        return availableManagers.filter(function (m) { return selectedManagerUids.includes(m.uid); });
    }, [availableManagers, selectedManagerUids]);
    // Filter by tab and search
    var displayedEquipment = (0, react_1.useMemo)(function () {
        return siteEquipment.filter(function (item) {
            if (filterTab === "UNIQUE" && item.type !== "UNIQUE")
                return false;
            if (filterTab === "BULK" && item.type !== "BULK")
                return false;
            if (searchQuery.trim()) {
                var q = searchQuery.toLowerCase();
                var matchesName = (item.name || "").toLowerCase().includes(q);
                var matchesInv = (item.inventoryNumber || "").toLowerCase().includes(q);
                if (!matchesName && !matchesInv)
                    return false;
            }
            return true;
        });
    }, [siteEquipment, filterTab, searchQuery]);
    // Audio recording handlers (Kreator dla kierowcy w rękawicach - niezależne, w 100% poprawne pliki audio dla każdej pozycji)
    var startRecordingSegment = function (stream) {
        var mimeType = "audio/webm";
        if (!MediaRecorder.isTypeSupported("audio/webm")) {
            if (MediaRecorder.isTypeSupported("audio/mp4"))
                mimeType = "audio/mp4";
            else if (MediaRecorder.isTypeSupported("audio/ogg"))
                mimeType = "audio/ogg";
        }
        audioChunksRef.current = [];
        var recorder = new MediaRecorder(stream, { mimeType: mimeType });
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = function (event) {
            if (event.data && event.data.size > 0) {
                audioChunksRef.current.push(event.data);
            }
        };
        recorder.onstop = function () {
            var dur = Math.max(1, recordingSecondsRef.current);
            if (audioChunksRef.current.length > 0) {
                var blob = new Blob(audioChunksRef.current, { type: mimeType });
                if (blob.size > 0) {
                    var newUrl = URL.createObjectURL(blob);
                    var newItem_1 = { blob: blob, url: newUrl, durationSec: dur };
                    residualRecordingsRef.current.push(newItem_1);
                    setResidualRecordings(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        newItem_1
                    ], false); });
                }
            }
            audioChunksRef.current = [];
            if (isTransitioningRef.current) {
                // Natychmiastowe przejście do kolejnego nagrania w locie z zachowaniem otwartego mikrofonu
                isTransitioningRef.current = false;
                if (mediaStreamRef.current && mediaStreamRef.current.active) {
                    startRecordingSegment(mediaStreamRef.current);
                }
            }
            else {
                // Zakończenie całej sesji nagrywania
                if (mediaStreamRef.current) {
                    mediaStreamRef.current.getTracks().forEach(function (track) { return track.stop(); });
                    mediaStreamRef.current = null;
                }
                setIsRecording(false);
            }
        };
        recorder.start(500);
        setIsRecording(true);
        setRecordingSeconds(0);
        recordingSecondsRef.current = 0;
        if (timerIntervalRef.current)
            clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = setInterval(function () {
            setRecordingSeconds(function (prev) {
                var next = prev + 1;
                recordingSecondsRef.current = next;
                return next;
            });
        }, 1000);
    };
    var startRecording = function () { return __awaiter(_this, void 0, void 0, function () {
        var stream, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setRecordingError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                        throw new Error("Twoja przeglądarka nie obsługuje nagrywania dźwięku.");
                    }
                    stream = mediaStreamRef.current;
                    if (!(!stream || !stream.active)) return [3 /*break*/, 3];
                    return [4 /*yield*/, navigator.mediaDevices.getUserMedia({ audio: true })];
                case 2:
                    stream = _a.sent();
                    mediaStreamRef.current = stream;
                    _a.label = 3;
                case 3:
                    isTransitioningRef.current = false;
                    startRecordingSegment(stream);
                    return [3 /*break*/, 5];
                case 4:
                    err_3 = _a.sent();
                    console.error("Błąd dostępu do mikrofonu:", err_3);
                    setRecordingError(err_3.message || "Brak dostępu do mikrofonu.");
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Kierowca klika NEXT: bieżąca pozycja jest zapisywana, nagrywanie kolejnej pozycji kontynuowane w locie
    var handleNextInRecording = function () {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== "recording")
            return;
        if (typeof window !== "undefined" && "vibrate" in navigator) {
            try {
                navigator.vibrate(60);
            }
            catch (_) { }
        }
        if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
        }
        isTransitioningRef.current = true;
        mediaRecorderRef.current.stop();
    };
    // Kierowca klika ZAKOŃCZ: ostatnia pozycja jest zapisywana, mikrofon wyłączony
    var handleFinishRecording = function () {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive")
            return;
        if (typeof window !== "undefined" && "vibrate" in navigator) {
            try {
                navigator.vibrate([40, 50, 40]);
            }
            catch (_) { }
        }
        if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
        }
        isTransitioningRef.current = false;
        mediaRecorderRef.current.stop();
    };
    // Anulowanie bieżącej (niezapisanej jeszcze) pozycji
    var cancelCurrentRecording = function () {
        isTransitioningRef.current = false;
        audioChunksRef.current = [];
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
            mediaRecorderRef.current.stop();
        }
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(function (track) { return track.stop(); });
            mediaStreamRef.current = null;
        }
        setIsRecording(false);
        if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
        }
        setRecordingSeconds(0);
        recordingSecondsRef.current = 0;
    };
    var deleteResidualRecording = function (index) {
        residualRecordingsRef.current = residualRecordingsRef.current.filter(function (_, i) { return i !== index; });
        setResidualRecordings(function (prev) {
            var item = prev[index];
            if (item === null || item === void 0 ? void 0 : item.url)
                URL.revokeObjectURL(item.url);
            return prev.filter(function (_, i) { return i !== index; });
        });
    };
    var clearAllRecordings = function () {
        residualRecordingsRef.current.forEach(function (r) {
            if (r.url)
                URL.revokeObjectURL(r.url);
        });
        residualRecordingsRef.current = [];
        setResidualRecordings([]);
    };
    var formatSeconds = function (sec) {
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return "".concat(m.toString().padStart(2, "0"), ":").concat(s.toString().padStart(2, "0"));
    };
    // Toggle accessory return status
    var handleToggleAccessory = function (itemId, accIndex, currentVal) {
        setSelectedAccessories(function (prev) {
            var _a, _b;
            return (__assign(__assign({}, prev), (_a = {}, _a[itemId] = __assign(__assign({}, (prev[itemId] || {})), (_b = {}, _b[accIndex] = !currentVal, _b)), _a)));
        });
    };
    // Calculate summary counts
    var totalUniqueChecked = (0, react_1.useMemo)(function () {
        return Object.values(selectedUnique).filter(Boolean).length;
    }, [selectedUnique]);
    var totalBulkChecked = (0, react_1.useMemo)(function () {
        return Object.values(selectedBulkQty).filter(function (qty) { return qty > 0; }).length;
    }, [selectedBulkQty]);
    var totalItemsCount = totalUniqueChecked + totalBulkChecked;
    var hasAnyRecording = residualRecordings.length > 0 || currentRecBlob !== null;
    var canSubmit = Boolean(selectedSiteId) && selectedManagerUids.length > 0 && (totalItemsCount > 0 || hasAnyRecording || selectedPhotos.length > 0);
    // SUBMIT FLOW:
    // 1. Upload audio & photos to Firebase Storage
    // 2. Transcribe residuals via AI (/api/parse-audio-residuals)
    // 3. Save protocol document to Firestore with status: "SZKIC_KIEROWCY"
    var handleSubmitProtocol = function () { return __awaiter(_this, void 0, void 0, function () {
        var selectedSite_1, siteName, driverFullName, uploadedAudioUrls, parsedResiduals, parsedTranscription, allRecordingsToProcess, allResiduals, allTranscriptions, i, rec, recMime, ext, timestamp, storagePath, storageRef, uploadedUrl, aiResponse, aiData, aiErr_1, uploadedPhotoUrls, i, photoFile, timestamp, photoPath, photoRef, pUrl, finalItems_1, selectedManagerNames, protocolDocData, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSiteId) {
                        alert("Proszę wybrać budowę!");
                        setCurrentStep(1);
                        return [2 /*return*/];
                    }
                    if (selectedManagerUids.length === 0) {
                        alert("Proszę wybrać przynajmniej jednego kierownika budowy!");
                        setCurrentStep(2);
                        return [2 /*return*/];
                    }
                    if (totalItemsCount === 0 && !hasAnyRecording && selectedPhotos.length === 0) {
                        alert("Wybierz sprzęt do zwrotu, nagraj resztki budowlane lub załącz przynajmniej jedno zdjęcie!");
                        return [2 /*return*/];
                    }
                    setIsSubmitting(true);
                    setSubmitStep("Inicjalizacja wysyłania protokołu...");
                    if (!(mediaRecorderRef.current && mediaRecorderRef.current.state === "recording")) return [3 /*break*/, 3];
                    setSubmitStep("Zapisywanie trwającego nagrania...");
                    return [4 /*yield*/, new Promise(function (resolve) {
                            isTransitioningRef.current = false;
                            var rec = mediaRecorderRef.current;
                            if (rec) {
                                var oldOnStop_1 = rec.onstop;
                                rec.onstop = function (ev) {
                                    if (oldOnStop_1)
                                        oldOnStop_1(ev);
                                    resolve();
                                };
                                rec.stop();
                            }
                            else {
                                resolve();
                            }
                        })];
                case 1:
                    _a.sent();
                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, 80); })];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _a.trys.push([3, 22, 23, 24]);
                    selectedSite_1 = sites.find(function (s) { return s.id === selectedSiteId; });
                    siteName = (selectedSite_1 === null || selectedSite_1 === void 0 ? void 0 : selectedSite_1.name) || "Nieznana budowa";
                    driverFullName = (user === null || user === void 0 ? void 0 : user.firstName) && (user === null || user === void 0 ? void 0 : user.lastName)
                        ? "".concat(user.firstName, " ").concat(user.lastName)
                        : ((user === null || user === void 0 ? void 0 : user.firstName) || "Kierowca");
                    uploadedAudioUrls = [];
                    parsedResiduals = [];
                    parsedTranscription = "";
                    allRecordingsToProcess = __spreadArray([], residualRecordingsRef.current, true);
                    if (!(allRecordingsToProcess.length > 0)) return [3 /*break*/, 15];
                    allResiduals = [];
                    allTranscriptions = [];
                    i = 0;
                    _a.label = 4;
                case 4:
                    if (!(i < allRecordingsToProcess.length)) return [3 /*break*/, 14];
                    rec = allRecordingsToProcess[i];
                    recMime = rec.blob.type || "audio/webm";
                    ext = recMime.includes("mp4") ? "mp4" : recMime.includes("ogg") ? "ogg" : "webm";
                    setSubmitStep("Wysy\u0142anie nagrania ".concat(i + 1, " z ").concat(allRecordingsToProcess.length, "..."));
                    timestamp = Date.now();
                    storagePath = "protocol_audio_drafts/".concat(selectedSiteId, "_").concat((user === null || user === void 0 ? void 0 : user.uid) || "driver", "_").concat(timestamp, "_").concat(i, ".").concat(ext);
                    storageRef = (0, storage_1.ref)(config_1.storage, storagePath);
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(storageRef, rec.blob, { contentType: recMime })];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(storageRef)];
                case 6:
                    uploadedUrl = _a.sent();
                    uploadedAudioUrls.push(uploadedUrl);
                    setSubmitStep("\uD83E\uDD16 AI weryfikuje nagranie ".concat(i + 1, " z ").concat(allRecordingsToProcess.length, " (Regu\u0142y Szefa i Magazynu)..."));
                    _a.label = 7;
                case 7:
                    _a.trys.push([7, 12, , 13]);
                    return [4 /*yield*/, fetch("/api/parse-audio-residuals", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                audioUrl: uploadedUrl,
                                mimeType: recMime,
                                bossRules: bossRules,
                                warehouseRules: warehouseRules,
                                bossCategoryRules: bossCategoryRules,
                                warehouseCategoryRules: warehouseCategoryRules
                            })
                        })];
                case 8:
                    aiResponse = _a.sent();
                    if (!aiResponse.ok) return [3 /*break*/, 10];
                    return [4 /*yield*/, aiResponse.json()];
                case 9:
                    aiData = _a.sent();
                    if (aiData.residuals && Array.isArray(aiData.residuals)) {
                        allResiduals.push.apply(allResiduals, aiData.residuals);
                    }
                    if (aiData.transcription) {
                        allTranscriptions.push("[Poz. ".concat(i + 1, "]: ").concat(aiData.transcription));
                    }
                    return [3 /*break*/, 11];
                case 10:
                    console.warn("AI parse residuals dla nagrania ".concat(i + 1, " zwrocilo blad"));
                    _a.label = 11;
                case 11: return [3 /*break*/, 13];
                case 12:
                    aiErr_1 = _a.sent();
                    console.error("Blad AI dla nagrania ".concat(i + 1, ":"), aiErr_1);
                    return [3 /*break*/, 13];
                case 13:
                    i++;
                    return [3 /*break*/, 4];
                case 14:
                    parsedResiduals = allResiduals;
                    parsedTranscription = allTranscriptions.join(" | ");
                    setTranscribedResiduals(allResiduals);
                    _a.label = 15;
                case 15:
                    uploadedPhotoUrls = [];
                    if (!(selectedPhotos.length > 0)) return [3 /*break*/, 20];
                    setSubmitStep("Wysy\u0142anie zdj\u0119\u0107 (".concat(selectedPhotos.length, ")..."));
                    i = 0;
                    _a.label = 16;
                case 16:
                    if (!(i < selectedPhotos.length)) return [3 /*break*/, 20];
                    photoFile = selectedPhotos[i];
                    timestamp = Date.now();
                    photoPath = "protocol_photos/".concat(selectedSiteId, "_").concat((user === null || user === void 0 ? void 0 : user.uid) || "driver", "_").concat(timestamp, "_").concat(i, ".jpg");
                    photoRef = (0, storage_1.ref)(config_1.storage, photoPath);
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(photoRef, photoFile)];
                case 17:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(photoRef)];
                case 18:
                    pUrl = _a.sent();
                    uploadedPhotoUrls.push(pUrl);
                    _a.label = 19;
                case 19:
                    i++;
                    return [3 /*break*/, 16];
                case 20:
                    // KROK 3: Przygotowanie listy zwracanego sprzętu
                    setSubmitStep("Zapisywanie protokołu w systemie...");
                    finalItems_1 = [];
                    // Pozycje UNIQUE - pobieramy osprzęt przypisany do tej maszyny na tej budowie
                    siteEquipment.forEach(function (item) {
                        if (item.type === "UNIQUE" && selectedUnique[item.id]) {
                            var itemAccs = getAccessoriesForItem(item.id, item.accessories);
                            var itemAccessories = itemAccs.map(function (acc, idx) {
                                var _a, _b;
                                var isChecked = (_b = (_a = selectedAccessories[item.id]) === null || _a === void 0 ? void 0 : _a[idx]) !== null && _b !== void 0 ? _b : (acc.mustReturn !== false);
                                return {
                                    name: acc.name,
                                    quantity: acc.quantity || 1,
                                    mustReturn: acc.mustReturn !== false,
                                    isReturning: isChecked
                                };
                            });
                            finalItems_1.push({
                                inventoryId: item.id,
                                name: item.name,
                                type: "UNIQUE",
                                inventoryNumber: item.inventoryNumber || "",
                                returnQty: 1,
                                declaredQty: 1,
                                declaredStatus: "sprawne",
                                unit: item.unit || "szt.",
                                accessories: itemAccessories
                            });
                        }
                    });
                    // Pozycje BULK
                    siteEquipment.forEach(function (item) {
                        if (item.type === "BULK") {
                            var qty = selectedBulkQty[item.id] || 0;
                            if (qty > 0) {
                                finalItems_1.push({
                                    inventoryId: item.id,
                                    name: item.name,
                                    type: "BULK",
                                    inventoryNumber: item.inventoryNumber || "",
                                    returnQty: qty,
                                    declaredQty: qty,
                                    declaredStatus: "sprawne",
                                    unit: item.unit || "szt.",
                                    accessories: []
                                });
                            }
                        }
                    });
                    selectedManagerNames = availableManagers
                        .filter(function (m) { return selectedManagerUids.includes(m.uid); })
                        .map(function (m) { return m.name; });
                    protocolDocData = {
                        type: "ZWROT",
                        status: "SZKIC_KIEROWCY",
                        documentSource: "KIEROWCA",
                        sourceId: selectedSiteId,
                        sourceName: siteName,
                        destinationId: "MAGAZYN",
                        destinationName: "MAGAZYN GŁÓWNY",
                        driverUid: (user === null || user === void 0 ? void 0 : user.uid) || "",
                        driverName: driverFullName,
                        targetManagerUids: selectedManagerUids,
                        targetManagerNames: selectedManagerNames,
                        targetManagerName: selectedManagerNames.join(", ") || null,
                        createdAt: new Date().toISOString(),
                        documentDate: new Date().toISOString().split("T")[0],
                        audioNoteUrl: uploadedAudioUrls[0] || null,
                        audioNoteUrls: uploadedAudioUrls,
                        voiceTranscription: parsedTranscription || null,
                        residuals: parsedResiduals,
                        photos: uploadedPhotoUrls.length > 0 ? uploadedPhotoUrls : [],
                        items: finalItems_1
                    };
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, "driver_drafts"), protocolDocData)];
                case 21:
                    _a.sent();
                    // Szkic kierowcy zapisany – alert e-mail o naruszeniu reguł zostanie wysłany dopiero w momencie ostatecznej akceptacji protokołu przez magazyniera
                    setSubmitSuccess(true);
                    return [3 /*break*/, 24];
                case 22:
                    err_4 = _a.sent();
                    console.error("Błąd podczas zapisywania protokołu:", err_4);
                    alert("Wystąpił błąd podczas wysyłania: " + (err_4.message || err_4));
                    return [3 /*break*/, 24];
                case 23:
                    setIsSubmitting(false);
                    return [7 /*endfinally*/];
                case 24: return [2 /*return*/];
            }
        });
    }); };
    // EKRAN SUKCESU
    if (submitSuccess) {
        var selectedSite_2 = sites.find(function (s) { return s.id === selectedSiteId; });
        return (<div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center p-6 text-center animate-fade-in font-sans">
        <div className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-slate-900/90 p-8 shadow-2xl space-y-6">
          <div className="text-6xl animate-bounce" aria-hidden="true">
            ✅
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-emerald-400">
              Protokół został wysłany!
            </h1>
            <p className="text-sm text-slate-300">
              Szkic zwrotu dla budowy{" "}
              <span className="font-bold text-amber-400">
                {(selectedSite_2 === null || selectedSite_2 === void 0 ? void 0 : selectedSite_2.name) || "wybranej budowy"}
              </span>{" "}
              został przekazany do Kierownika.
            </p>
          </div>

          {/* Podsumowanie AI resztek jeśli były */}
          {transcribedResiduals.length > 0 && (<div className="rounded-2xl border border-purple-500/30 bg-purple-950/40 p-4 text-left space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-purple-300">
                <span>🤖 AI rozpoznało z nagrania ({transcribedResiduals.length} poz.):</span>
              </div>
              <ul className="text-xs text-slate-200 space-y-1">
                {transcribedResiduals.map(function (r, i) { return (<li key={i} className="flex items-center justify-between border-b border-purple-900/40 pb-1">
                    <span>• {r.name}</span>
                    <span className="font-bold text-purple-300">{r.quantity} {r.unit} {r.isWaste ? "(odpad)" : ""}</span>
                  </li>); })}
              </ul>
            </div>)}

          <div className="pt-2">
            <link_1.default href="/plac" className="w-full block py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 font-black text-base shadow-lg transition active:scale-95">
              Wróć do menu głównego
            </link_1.default>
          </div>
        </div>
      </div>);
    }
    return (<div className={"min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none ".concat(currentStep === 3 ? "pb-28" : "pb-8")}>
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur shadow-xl">
        <div className="max-w-xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
          <link_1.default href="/plac" className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 active:scale-95 transition min-h-[40px]">
            <span>←</span>
            <span>Wróć</span>
          </link_1.default>

          <div className="min-w-0 text-center flex-1">
            <h1 className="text-base font-black tracking-wider text-purple-400 leading-tight uppercase flex items-center justify-center gap-1.5">
              <span>📋</span>
              <span>Wypisz Protokół</span>
            </h1>
            <p className="text-[10px] font-bold text-slate-400 tracking-wide leading-tight truncate">
              Krok {currentStep} z 3 · Kreator zwrotu sprzętu
            </p>
          </div>

          <div className="shrink-0 text-right">
            <span className="text-[10px] font-mono text-slate-400 block">Kierowca:</span>
            <span className="text-xs font-bold text-slate-200 block truncate max-w-[90px]">
              {(user === null || user === void 0 ? void 0 : user.firstName) || "Kierowca"}
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-xl mx-auto w-full p-4 flex-1 space-y-4">
        {/* WIZARD STEPPER */}
        <div className="flex items-center justify-between gap-1 p-1.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-md">
          <button type="button" onClick={function () { return setCurrentStep(1); }} className={"flex-1 py-2 px-1.5 rounded-xl text-center text-xs font-bold transition flex items-center justify-center gap-1.5 ".concat(currentStep === 1
            ? "bg-purple-600 text-white shadow font-black"
            : selectedSiteId
                ? "bg-purple-950/40 text-purple-300 hover:bg-purple-900/50"
                : "text-slate-500 hover:text-slate-300")}>
            <span className={"w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ".concat(currentStep === 1 ? "bg-white text-purple-900" : "bg-slate-800 text-slate-300")}>
              1
            </span>
            <span className="truncate">1. Budowa</span>
          </button>

          <span className="text-slate-600 text-xs px-0.5">➔</span>

          <button type="button" disabled={!selectedSiteId} onClick={function () { return selectedSiteId && setCurrentStep(2); }} className={"flex-1 py-2 px-1.5 rounded-xl text-center text-xs font-bold transition flex items-center justify-center gap-1.5 ".concat(currentStep === 2
            ? "bg-purple-600 text-white shadow font-black"
            : selectedManagerUids.length > 0
                ? "bg-purple-950/40 text-purple-300 hover:bg-purple-900/50"
                : !selectedSiteId
                    ? "text-slate-600 opacity-40 cursor-not-allowed"
                    : "text-slate-400 hover:bg-slate-800")}>
            <span className={"w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ".concat(currentStep === 2 ? "bg-white text-purple-900" : "bg-slate-800 text-slate-300")}>
              2
            </span>
            <span className="truncate">2. Kierownik</span>
          </button>

          <span className="text-slate-600 text-xs px-0.5">➔</span>

          <button type="button" disabled={!selectedSiteId || selectedManagerUids.length === 0} onClick={function () { return selectedSiteId && selectedManagerUids.length > 0 && setCurrentStep(3); }} className={"flex-1 py-2 px-1.5 rounded-xl text-center text-xs font-bold transition flex items-center justify-center gap-1.5 ".concat(currentStep === 3
            ? "bg-purple-600 text-white shadow font-black"
            : !selectedSiteId || selectedManagerUids.length === 0
                ? "text-slate-600 opacity-40 cursor-not-allowed"
                : "text-slate-400 hover:bg-slate-800")}>
            <span className={"w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ".concat(currentStep === 3 ? "bg-white text-purple-900" : "bg-slate-800 text-slate-300")}>
              3
            </span>
            <span className="truncate">3. Sprzęt</span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* KROK 1: WYBÓR BUDOWY */}
        {/* ========================================================================= */}
        {currentStep === 1 && (<section className="rounded-3xl border border-purple-500/30 bg-gradient-to-br from-purple-950/20 via-slate-900 to-slate-950 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-purple-600/30 border border-purple-500/50 flex items-center justify-center text-sm font-black text-purple-300">
                  1
                </span>
                <div>
                  <h2 className="text-sm font-black text-white tracking-wide uppercase">
                    Wybierz budowę
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Skąd zabierasz sprzęt lub resztki?
                  </p>
                </div>
              </div>
              {selectedSiteId && (<span className="text-[10px] bg-purple-900/80 text-purple-300 px-2.5 py-1 rounded-full font-bold border border-purple-700/60">
                  Sprzęt: {siteEquipment.length} poz.
                </span>)}
            </div>

            {loading ? (<div className="p-8 text-center text-xs text-slate-400 animate-pulse bg-slate-950/50 rounded-2xl border border-slate-800">
                Ładowanie listy budów...
              </div>) : (<div className="space-y-3">
                <label className="text-[11px] font-bold text-slate-300 block uppercase">
                  Wybierz budowę z listy:
                </label>
                <select value={selectedSiteId} onChange={function (e) { return setSelectedSiteId(e.target.value); }} className="w-full p-4 rounded-2xl border-2 border-purple-500/40 bg-slate-900 text-white font-bold text-sm outline-none focus:border-purple-400 transition cursor-pointer shadow-inner">
                  <option value="" disabled>-- Kliknij, aby wybrać budowę --</option>
                  {sites.map(function (s) { return (<option key={s.id} value={s.id}>
                      {s.name} {s.managerName ? "(Kierownik: ".concat(s.managerName, ")") : ""}
                    </option>); })}
                </select>
              </div>)}

            {selectedSite && (<div className="p-4 rounded-2xl bg-purple-950/30 border border-purple-500/30 space-y-2">
                <div className="text-xs font-black text-purple-300 flex items-center gap-2">
                  <span>📍</span>
                  <span>{selectedSite.name}</span>
                </div>
                <div className="text-[11px] text-slate-300 flex items-center justify-between">
                  <span>Sprzęt zarejestrowany na budowie:</span>
                  <strong className="text-amber-400 font-mono text-xs">{siteEquipment.length} pozycji</strong>
                </div>
                {selectedSite.managerName && (<div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>Domyślny kierownik budowy:</span>
                    <span className="text-slate-200 font-medium">{selectedSite.managerName}</span>
                  </div>)}
              </div>)}

            <div className="pt-2">
              <button type="button" disabled={!selectedSiteId} onClick={function () { return setCurrentStep(2); }} className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-600 text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 active:scale-95 transition min-h-[52px]">
                <span>DALEJ: WYBIERZ KIEROWNIKA</span>
                <span className="text-base">➔</span>
              </button>
            </div>
          </section>)}

        {/* ========================================================================= */}
        {/* KROK 2: WYBÓR KIEROWNIKÓW */}
        {/* ========================================================================= */}
        {currentStep === 2 && (<section className="rounded-3xl border border-purple-500/30 bg-gradient-to-br from-purple-950/20 via-slate-900 to-slate-950 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-purple-600/30 border border-purple-500/50 flex items-center justify-center text-sm font-black text-purple-300">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-black text-white tracking-wide uppercase">
                    Wybierz Kierowników
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Dla kogo wystawiasz ten protokół zwrotu?
                  </p>
                </div>
              </div>
              {selectedManagerUids.length > 0 && (<span className="text-[10px] bg-purple-900/80 text-purple-300 px-2.5 py-1 rounded-full font-black border border-purple-700/60">
                  Wybrano: {selectedManagerUids.length}
                </span>)}
            </div>

            {/* Wybrana budowa kontekst */}
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-mono text-slate-400 block uppercase">Budowa:</span>
                <span className="text-xs font-black text-white truncate block">
                  📍 {(selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.name) || "Brak"}
                </span>
              </div>
              <button type="button" onClick={function () { return setCurrentStep(1); }} className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 active:scale-95 transition shrink-0">
                ✏️ Zmień
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-300 block uppercase">
                Zaznacz kierownika lub kierowników (możesz wybrać kilku):
              </label>

              {availableManagers.length === 0 ? (<p className="text-xs text-slate-400 italic p-3 bg-slate-950 rounded-xl border border-slate-800">
                  Brak w systemie osób z uprawnieniem do wystawiania zwrotów elektronicznych.
                </p>) : (<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {availableManagers.map(function (m) {
                    var isSelected = selectedManagerUids.includes(m.uid);
                    return (<button key={m.uid} type="button" onClick={function () {
                            setSelectedManagerUids(function (prev) {
                                return prev.includes(m.uid) ? prev.filter(function (id) { return id !== m.uid; }) : __spreadArray(__spreadArray([], prev, true), [m.uid], false);
                            });
                        }} className={"p-3.5 rounded-2xl border text-left text-xs font-bold transition flex items-center justify-between gap-2 active:scale-95 ".concat(isSelected
                            ? "bg-purple-600 text-white border-purple-400 shadow-md ring-2 ring-purple-400/40"
                            : "bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-600")}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={"w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ".concat(isSelected ? "bg-white text-purple-700" : "bg-slate-800 text-slate-400")}>
                            {isSelected ? "✓" : "👤"}
                          </div>
                          <span className="truncate text-xs font-bold leading-tight">{m.name}</span>
                        </div>
                        <span className={"text-[11px] font-black shrink-0 px-2 py-0.5 rounded-full ".concat(isSelected ? "bg-white/20 text-white" : "text-slate-500")}>
                          {isSelected ? "Wybrano" : "+ Dodaj"}
                        </span>
                      </button>);
                })}
                </div>)}
            </div>

            {/* Przyciski nawigacji kroku 2 */}
            <div className="flex gap-2.5 pt-2">
              <button type="button" onClick={function () { return setCurrentStep(1); }} className="py-3.5 px-4 rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition">
                <span>←</span>
                <span>Wstecz</span>
              </button>
              <button type="button" disabled={selectedManagerUids.length === 0} onClick={function () { return setCurrentStep(3); }} className="flex-1 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-600 text-white font-black text-xs shadow-xl flex items-center justify-center gap-2 active:scale-95 transition min-h-[50px]">
                <span>DALEJ: SPRZĘT I NOTATKA</span>
                <span className="text-sm">➔</span>
              </button>
            </div>
          </section>)}

        {/* ========================================================================= */}
        {/* KROK 3: SPRZĘT I NOTATKA GŁOSOWA (RESZTKI BUDOWLANE) */}
        {/* ========================================================================= */}
        {currentStep === 3 && (<div className="space-y-4">
            {/* SUB-NAWIGACJA KROKU 3 */}
            <div className="flex gap-1.5 p-1 rounded-2xl bg-slate-900 border border-slate-800 shadow-md">
              <button type="button" onClick={function () { return setStep3Tab("SPRZET"); }} className={"flex-1 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 ".concat(step3Tab === "SPRZET"
                ? "bg-amber-500 text-slate-950 shadow-md"
                : "text-slate-400 hover:text-white hover:bg-slate-800")}>
                <span>📦</span>
                <span>Sprzęt</span>
                {totalItemsCount > 0 && (<span className={"text-[10px] font-black px-1.5 py-0.5 rounded-full ".concat(step3Tab === "SPRZET" ? "bg-slate-950/40 text-slate-900" : "bg-amber-500/20 text-amber-400")}>{totalItemsCount}</span>)}
              </button>
              <button type="button" onClick={function () { return setStep3Tab("RESZTKI"); }} className={"flex-1 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 ".concat(step3Tab === "RESZTKI"
                ? "bg-blue-600 text-white shadow-md"
                : "text-slate-400 hover:text-white hover:bg-slate-800")}>
                <span>🎙️</span>
                <span>Resztki & Zdjęcia</span>
                {(hasAnyRecording || selectedPhotos.length > 0) && (<span className={"text-[10px] font-black px-1.5 py-0.5 rounded-full ".concat(step3Tab === "RESZTKI" ? "bg-white/20 text-white" : "bg-blue-500/20 text-blue-400")}>
                    {residualRecordings.length + (currentRecBlob ? 1 : 0) + selectedPhotos.length}
                  </span>)}
              </button>
            </div>
            {/* Podsumowanie wybranej budowy i kierowników */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 shadow-md">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-white font-black flex items-center gap-1.5 truncate">
                  <span>📍</span>
                  <span className="truncate">{selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.name}</span>
                </div>
                <div className="text-[11px] text-purple-400 font-bold flex items-center gap-1.5 truncate mt-0.5">
                  <span>👤</span>
                  <span className="truncate">
                    {selectedManagers.length > 0 ? selectedManagers.map(function (m) { return m.name; }).join(", ") : "Brak"}
                  </span>
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button type="button" onClick={function () { return setCurrentStep(1); }} className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 active:scale-95 transition">
                  📍 Budowa
                </button>
                <button type="button" onClick={function () { return setCurrentStep(2); }} className="px-2.5 py-1.5 rounded-lg border border-purple-700/60 bg-purple-950/60 hover:bg-purple-900/60 text-[10px] font-bold text-purple-300 active:scale-95 transition">
                  👤 Kierownik ({selectedManagerUids.length})
                </button>
              </div>
            </div>

            {/* SEKCJA SPRZĘTU NA BUDOWIE */}
            {step3Tab === "SPRZET" && <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black tracking-wider text-amber-400 uppercase flex items-center gap-1.5">
                  <span>📦</span>
                  <span>Sprzęt na budowie (Zaznacz co zabierasz)</span>
                </label>
                <span className="text-[11px] font-black text-emerald-400">
                  Wybrano: {totalItemsCount}
                </span>
              </div>

              {/* Zakładki filtrów & Wyszukiwarka */}
              <div className="space-y-2">
                <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button type="button" onClick={function () { return setFilterTab("ALL"); }} className={"flex-1 py-1.5 rounded-lg text-[11px] font-bold transition ".concat(filterTab === "ALL"
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-400 hover:text-white")}>
                    Wszystko ({siteEquipment.length})
                  </button>
                  <button type="button" onClick={function () { return setFilterTab("UNIQUE"); }} className={"flex-1 py-1.5 rounded-lg text-[11px] font-bold transition ".concat(filterTab === "UNIQUE"
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-400 hover:text-white")}>
                    Narzędzia ({siteEquipment.filter(function (i) { return i.type === "UNIQUE"; }).length})
                  </button>
                  <button type="button" onClick={function () { return setFilterTab("BULK"); }} className={"flex-1 py-1.5 rounded-lg text-[11px] font-bold transition ".concat(filterTab === "BULK"
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-400 hover:text-white")}>
                    Masowe ({siteEquipment.filter(function (i) { return i.type === "BULK"; }).length})
                  </button>
                </div>

                <input type="text" placeholder="🔍 Szukaj sprzętu po nazwie lub nr inwentarzowym..." value={searchQuery} onChange={function (e) { return setSearchQuery(e.target.value); }} className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-xs text-slate-200 outline-none focus:border-amber-400"/>
              </div>

              {/* Lista elementów */}
              {displayedEquipment.length === 0 ? (<div className="text-center p-8 text-slate-500 text-xs">
                  {searchQuery ? "Brak wyników dla podanej frazy." : "Brak zarejestrowanego sprzętu na tej budowie."}
                </div>) : (<div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                  {displayedEquipment.map(function (item) {
                        var _a;
                        var qtyOnSite = ((_a = item.allocations) === null || _a === void 0 ? void 0 : _a[selectedSiteId]) || 0;
                        var isUnique = item.type === "UNIQUE";
                        var isCheckedUnique = selectedUnique[item.id] || false;
                        var currentBulkQty = selectedBulkQty[item.id] || 0;
                        var isItemChosen = isUnique ? isCheckedUnique : currentBulkQty > 0;
                        var itemAccs = isUnique ? getAccessoriesForItem(item.id, item.accessories) : [];
                        return (<div key={item.id} className={"p-3.5 rounded-2xl border transition ".concat(isItemChosen
                                ? "border-amber-400/80 bg-amber-950/20 shadow-md"
                                : "border-slate-800 bg-slate-950/60 hover:border-slate-700")}>
                        {/* Nagłówek elementu */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-slate-100">
                                {item.name}
                              </span>
                              {item.inventoryNumber && (<span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-bold">
                                  #{item.inventoryNumber}
                                </span>)}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Na budowie: <strong className="text-slate-200">{qtyOnSite} {item.unit || "szt."}</strong>
                            </p>
                          </div>

                          {/* Akcja wyboru: Checkbox dla UNIQUE, Stepper dla BULK */}
                          {isUnique ? (<label className="flex items-center gap-2 cursor-pointer shrink-0 select-none bg-slate-900 border border-slate-700 px-3 py-2 rounded-xl active:scale-95 transition">
                              <input type="checkbox" checked={isCheckedUnique} onChange={function (e) {
                                    var checked = e.target.checked;
                                    setSelectedUnique(function (prev) {
                                        var _a;
                                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = checked, _a)));
                                    });
                                    // Inicjalizacja domyślnego zaznaczenia osprzętu
                                    if (checked && itemAccs.length > 0) {
                                        var accState_1 = {};
                                        itemAccs.forEach(function (a, idx) {
                                            accState_1[idx] = a.mustReturn !== false; // mustReturn domyślnie zaznaczony
                                        });
                                        setSelectedAccessories(function (prev) {
                                            var _a;
                                            return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = accState_1, _a)));
                                        });
                                    }
                                }} className="w-5 h-5 rounded text-amber-500 focus:ring-amber-400 border-slate-600 bg-slate-800 cursor-pointer"/>
                              <span className={"text-xs font-black ".concat(isCheckedUnique ? "text-amber-400" : "text-slate-400")}>
                                {isCheckedUnique ? "Zabrane" : "Zabieram"}
                              </span>
                            </label>) : (<div className="flex items-center gap-1.5 shrink-0 bg-slate-900 border border-slate-700 p-1 rounded-xl">
                              <button type="button" onClick={function () {
                                    setSelectedBulkQty(function (prev) {
                                        var _a;
                                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = Math.max(0, (prev[item.id] || 0) - 1), _a)));
                                    });
                                }} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-sm flex items-center justify-center active:scale-90 transition">
                                -
                              </button>
                              <input type="number" min={0} max={qtyOnSite} value={currentBulkQty || ""} placeholder="0" onChange={function (e) {
                                    var val = Math.min(qtyOnSite, Math.max(0, Number(e.target.value) || 0));
                                    setSelectedBulkQty(function (prev) {
                                        var _a;
                                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = val, _a)));
                                    });
                                }} className="w-12 text-center bg-transparent text-sm font-black text-amber-400 outline-none"/>
                              <button type="button" onClick={function () {
                                    setSelectedBulkQty(function (prev) {
                                        var _a;
                                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = Math.min(qtyOnSite, (prev[item.id] || 0) + 1), _a)));
                                    });
                                }} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-sm flex items-center justify-center active:scale-90 transition">
                                +
                              </button>
                            </div>)}
                        </div>

                        {/* SEKCJA OSPRZĘTU DLA WYBRANEJ MASZYNY */}
                        {isUnique && isCheckedUnique && itemAccs.length > 0 && (<div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-purple-400 flex items-center gap-1">
                              <span>📦</span>
                              <span>Osprzęt do tego urządzenia (odhacz co wraca):</span>
                            </p>
                            <div className="space-y-1.5">
                              {itemAccs.map(function (acc, accIdx) {
                                    var _a, _b;
                                    var isAccChecked = (_b = (_a = selectedAccessories[item.id]) === null || _a === void 0 ? void 0 : _a[accIdx]) !== null && _b !== void 0 ? _b : (acc.mustReturn !== false);
                                    return (<label key={accIdx} className={"flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition ".concat(isAccChecked
                                            ? "bg-purple-950/30 border-purple-500/40 text-slate-200"
                                            : "bg-slate-900/60 border-slate-800 text-slate-500 line-through")}>
                                    <div className="flex items-center gap-2">
                                      <input type="checkbox" checked={isAccChecked} onChange={function () { return handleToggleAccessory(item.id, accIdx, isAccChecked); }} className="w-4 h-4 rounded text-purple-500 focus:ring-purple-400 border-slate-600 bg-slate-800 cursor-pointer"/>
                                      <span className="font-semibold">{acc.name}</span>
                                      {acc.quantity && acc.quantity > 1 && (<span className="text-[10px] text-slate-400 font-mono">({acc.quantity} szt.)</span>)}
                                    </div>
                                    {acc.mustReturn && (<span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-950/80 text-red-400 border border-red-800/60">
                                        ⚠️ Musi wrócić
                                      </span>)}
                                  </label>);
                                })}
                            </div>
                          </div>)}
                      </div>);
                    })}
                </div>)}
            </section>}

            {/* SEKCJA RESZTEK BUDOWLANYCH - NAGRANIE AUDIO AI */}
            {step3Tab === "RESZTKI" && <>
            <section className="rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-950/25 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-2xl space-y-4">
              {/* Nagłówek sekcji */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🎙️</span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black tracking-wider text-blue-300 uppercase">
                      Kreator Resztek (Tryb dla Kierowcy)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Wygodne nagrywanie pod rękawice: mów i klikaj <strong>NEXT</strong>
                    </p>
                  </div>
                </div>
                {(bossRules || warehouseRules) && (<span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-700/60 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                    <span>📜</span>
                    <span>Weryfikacja reguł AI aktywna</span>
                  </span>)}
              </div>

              {recordingError && (<div className="p-3.5 rounded-2xl bg-red-950/80 border border-red-700 text-red-300 text-xs flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{recordingError}</span>
                </div>)}

              {/* GŁÓWNY PANEL KREATORA DLA KIEROWCY */}
              {isRecording ? (
                /* TRYB W TRAKCIE NAGRYWANIA */
                <div className="rounded-3xl bg-slate-950/90 border-2 border-red-500/60 p-5 sm:p-6 text-center space-y-4 shadow-[0_0_35px_rgba(239,68,68,0.25)] animate-fade-in">
                  <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-red-950/90 border border-red-600 text-red-300 animate-pulse">
                    <span className="w-3 h-3 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]"/>
                    <span className="text-xs font-black tracking-wider uppercase">
                      NAGRYWANIE POZYCJI #{residualRecordings.length + 1}
                    </span>
                  </div>

                  {/* Duży stoper */}
                  <div className="text-4xl sm:text-5xl font-mono font-black text-white tracking-widest py-1">
                    {formatSeconds(recordingSeconds)}
                  </div>

                  <p className="text-xs text-slate-300 font-medium">
                    Powiedz co zabierasz (np. <em>„3 worki kleju Atlas”</em>) i kliknij <strong>DALEJ (NEXT)</strong>
                  </p>

                  {/* DWA WIELKIE PRZYCISKI DLA KIEROWCY W RĘKAWICACH */}
                  <div className="space-y-3 pt-2">
                    {/* Przycisk NEXT */}
                    <button type="button" onClick={handleNextInRecording} className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 active:scale-95 text-white font-black text-base sm:text-lg shadow-xl shadow-indigo-900/40 border border-indigo-400/30 flex flex-col items-center justify-center min-h-[72px] transition">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">➡️</span>
                        <span>ZAPISZ I NASTĘPNA (POZ. {residualRecordings.length + 2})</span>
                      </div>
                      <span className="text-[11px] font-normal text-blue-200 opacity-90">
                        Zapisuje tę rzecz i od razu nagrywa kolejną
                      </span>
                    </button>

                    {/* Przycisk ZAKOŃCZ */}
                    <button type="button" onClick={handleFinishRecording} className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-95 text-white font-black text-sm sm:text-base shadow-lg shadow-emerald-900/40 border border-emerald-400/30 flex flex-col items-center justify-center min-h-[64px] transition">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">🏁</span>
                        <span>ZAKOŃCZ NAGRYWANIE</span>
                      </div>
                      <span className="text-[10px] font-normal text-emerald-200 opacity-90">
                        Zapisuje tę pozycję i zamyka sesję
                      </span>
                    </button>
                  </div>

                  {/* Anulowanie pojedynczej pozycji */}
                  <button type="button" onClick={cancelCurrentRecording} className="text-xs text-red-400 hover:text-red-300 font-bold transition pt-1 flex items-center justify-center gap-1 mx-auto">
                    <span>✕</span>
                    <span>Anuluj tę bieżącą pozycję</span>
                  </button>
                </div>) : (
                /* TRYB GOTOWOŚCI / PRZEGLĄDU */
                <div className="space-y-4">
                  {/* Lista już nagranych pozycji */}
                  {residualRecordings.length > 0 && (<div className="space-y-2 rounded-2xl bg-slate-950/60 border border-slate-800 p-3.5">
                      <div className="flex items-center justify-between text-xs pb-1">
                        <span className="font-black text-emerald-400 flex items-center gap-1.5 uppercase tracking-wide">
                          <span>✓</span>
                          <span>Nagrane pozycje ({residualRecordings.length}):</span>
                        </span>
                        <button type="button" onClick={clearAllRecordings} className="text-[11px] text-red-400 hover:text-red-300 font-bold transition">
                          Wyczyść wszystkie
                        </button>
                      </div>

                      <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                        {residualRecordings.map(function (rec, idx) { return (<div key={idx} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/80 border border-blue-900/40">
                            <span className="text-xs font-black text-blue-300 bg-blue-950/80 border border-blue-800 px-2 py-1 rounded-lg shrink-0">
                              #{idx + 1}
                            </span>
                            <audio src={rec.url} controls className="flex-1 min-w-0" style={{ height: "34px" }}/>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                              {formatSeconds(rec.durationSec)}
                            </span>
                            <button type="button" onClick={function () { return deleteResidualRecording(idx); }} className="w-8 h-8 rounded-lg bg-red-950/70 border border-red-800/60 text-red-400 hover:text-red-300 active:scale-90 flex items-center justify-center text-sm transition shrink-0" title="Usuń tę pozycję">
                              ✕
                            </button>
                          </div>); })}
                      </div>
                    </div>)}

                  {/* DUŻY PRZYCISK START / DODAJ KOLEJNĄ */}
                  <div className="space-y-2">
                    <button type="button" onClick={startRecording} className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 active:scale-95 text-white font-black text-base sm:text-lg shadow-xl shadow-indigo-900/30 border border-indigo-400/30 flex flex-col items-center justify-center min-h-[76px] transition">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">🎙️</span>
                        <span>
                          {residualRecordings.length === 0
                        ? "ROZPOCZNIJ KREATOR NAGRYWANIA"
                        : "NAGRAJ KOLEJN\u0104 (POZ. ".concat(residualRecordings.length + 1, ")")}
                        </span>
                      </div>
                      <span className="text-xs font-normal text-blue-100 opacity-90 mt-0.5">
                        {residualRecordings.length === 0
                        ? "Wymień pierwszą resztkę – po nagraniu klikniesz NEXT dla kolejnej"
                        : "Dodaj kolejną rzecz do protokołu zwrotu"}
                      </span>
                    </button>

                    <p className="text-[11px] text-center text-slate-400">
                      AI przesłucha każde nagranie, sporządzi transkrypcję i sprawdzi zgodność z regułami Szefa oraz Magazynu.
                    </p>
                  </div>
                </div>)}
            </section>

            {/* SEKCJA ZDJĘĆ Z BUDOWY */}
            <section className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/20 via-slate-900 to-slate-950 p-4 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black tracking-wider text-emerald-400 uppercase flex items-center gap-1.5">
                  <span>📸</span>
                  <span>Zdjęcia z budowy (Opcjonalnie)</span>
                </label>
                {selectedPhotos.length > 0 && (<span className="text-[10px] bg-emerald-900/80 text-emerald-300 px-2.5 py-0.5 rounded-full font-bold border border-emerald-700/60">
                    Załączono: {selectedPhotos.length}
                  </span>)}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Zrób aparatem lub załącz z galerii zdjęcia pakunku, palet z chemią, resztek lub stanu zwracanego sprzętu.
              </p>

              {/* Przycisk dodawania zdjęć */}
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-2xl border-2 border-dashed border-emerald-500/40 bg-emerald-950/20 hover:bg-emerald-950/40 text-emerald-300 font-bold text-xs cursor-pointer active:scale-95 transition">
                <span className="text-lg">📷</span>
                <span>Zrób zdjęcie lub wybierz z galerii</span>
                <input type="file" accept="image/*" capture="environment" multiple onChange={handlePhotoSelect} className="hidden"/>
              </label>

              {/* Miniatury wybranych zdjęć */}
              {photoPreviews.length > 0 && (<div className="grid grid-cols-3 gap-2 pt-1">
                  {photoPreviews.map(function (previewUrl, pIdx) { return (<div key={pIdx} className="relative rounded-xl overflow-hidden border border-slate-700 aspect-square group bg-black shadow-sm">
                      <img src={previewUrl} alt={"Foto ".concat(pIdx + 1)} className="w-full h-full object-cover"/>
                      <button type="button" onClick={function () { return handleRemovePhoto(pIdx); }} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600/90 text-white font-black text-xs flex items-center justify-center shadow-lg active:scale-90 transition" title="Usuń zdjęcie">
                        &times;
                      </button>
                    </div>); })}
                </div>)}
            </section>
            </>}
          </div>)}
      </main>

      {/* Floating Bottom Bar: Podsumowanie & Wysyłka (Widoczne w Kroku 3) */}
      {currentStep === 3 && (<footer className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800 bg-slate-900/95 backdrop-blur shadow-2xl p-3">
          <div className="max-w-xl mx-auto w-full space-y-2">
            {/* Submitting progress status */}
            {isSubmitting && (<div className="p-3 rounded-2xl bg-purple-950/90 border border-purple-600 text-center space-y-1 animate-pulse">
                <div className="text-xs font-black text-purple-300">
                  ⏳ {submitStep}
                </div>
                <p className="text-[10px] text-slate-400">
                  Proszę nie zamykać aplikacji, trwa wysyłanie...
                </p>
              </div>)}

            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={function () { return setCurrentStep(2); }} className="py-3 px-3.5 rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1 shrink-0 active:scale-95 transition">
                <span>←</span>
                <span>Wróć</span>
              </button>

              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  Wybrano do zwrotu:
                </div>
                <div className="text-xs font-black text-white truncate">
                  <span className="text-amber-400 font-bold">{totalItemsCount}</span> poz. sprzętu
                  {hasAnyRecording ? (residualRecordings.length > 0 ? " \u00B7 \uD83C\uDF99\uFE0F Resztki (".concat(residualRecordings.length, ")") : " · 🎙️ Resztka (1)") : ""}
                  {selectedPhotos.length > 0 ? " \u00B7 \uD83D\uDCF8 Foto (".concat(selectedPhotos.length, ")") : ""}
                </div>
              </div>

              <button type="button" disabled={!canSubmit || isSubmitting} onClick={handleSubmitProtocol} className="py-3.5 px-5 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-600 font-black text-xs text-white shadow-xl active:scale-95 transition flex items-center gap-2 min-h-[50px] shrink-0">
                <span>🚀</span>
                <span>{isSubmitting ? "WYSYŁANIE..." : "WYŚLIJ PROTOKÓŁ"}</span>
              </button>
            </div>
          </div>
        </footer>)}
    </div>);
}
