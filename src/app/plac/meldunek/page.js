'use client';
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
exports.default = PlacMeldunekPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var image_compress_1 = require("@/lib/plac/image-compress");
var plac_offline_db_1 = require("@/lib/db/plac-offline-db");
var types_1 = require("@/components/plac/meldunek/types");
var WizardShell_1 = require("@/components/plac/meldunek/WizardShell");
var StartModesStep_1 = require("@/components/plac/meldunek/StartModesStep");
var SitePickerStep_1 = require("@/components/plac/meldunek/SitePickerStep");
var ChoiceSteps_1 = require("@/components/plac/meldunek/ChoiceSteps");
var PhotoCaptureStep_1 = require("@/components/plac/meldunek/PhotoCaptureStep");
var DocPreviewStep_1 = require("@/components/plac/meldunek/DocPreviewStep");
var VoiceNoteStep_1 = require("@/components/plac/meldunek/VoiceNoteStep");
var ParagonSteps_1 = require("@/components/plac/meldunek/ParagonSteps");
var VoiceFlowSteps_1 = require("@/components/plac/meldunek/VoiceFlowSteps");
var DoneStep_1 = require("@/components/plac/meldunek/DoneStep");
function getLocalDateStr(offsetDays) {
    if (offsetDays === void 0) { offsetDays = 0; }
    var d = new Date();
    d.setDate(d.getDate() + offsetDays);
    var year = d.getFullYear();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return "".concat(year, "-").concat(month, "-").concat(day);
}
function formatShortDateChip(dateStr, todayStr) {
    if (dateStr === todayStr)
        return 'Dziś';
    var parts = dateStr.split('-');
    if (parts.length === 3)
        return "".concat(parts[2], ".").concat(parts[1]);
    return dateStr;
}
function getPageUploadName(file, idx) {
    var mime = (file.type || '').toLowerCase();
    var origName = file instanceof File ? file.name.toLowerCase() : '';
    var isPdf = mime === 'application/pdf' || origName.endsWith('.pdf');
    return isPdf ? "strona_".concat(idx + 1, ".pdf") : "strona_".concat(idx + 1, ".jpg");
}
function isNetworkFailure(err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
        return true;
    if (err instanceof TypeError)
        return true;
    var msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    return (msg.includes('failed to fetch') ||
        msg.includes('network') ||
        msg.includes('load failed') ||
        msg.includes('abort') ||
        msg.includes('timeout'));
}
function fetchWithQuickRetry(url_1, init_1) {
    return __awaiter(this, arguments, void 0, function (url, init, timeoutMs, maxRetries) {
        var lastError, _loop_1, attempt, state_1;
        if (timeoutMs === void 0) { timeoutMs = 20000; }
        if (maxRetries === void 0) { maxRetries = 1; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _loop_1 = function (attempt) {
                        var controller, timer, res, err_1;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    controller = new AbortController();
                                    timer = setTimeout(function () { return controller.abort(); }, timeoutMs);
                                    _b.label = 1;
                                case 1:
                                    _b.trys.push([1, 3, , 6]);
                                    return [4 /*yield*/, fetch(url, __assign(__assign({}, init), { signal: controller.signal }))];
                                case 2:
                                    res = _b.sent();
                                    clearTimeout(timer);
                                    return [2 /*return*/, { value: res }];
                                case 3:
                                    err_1 = _b.sent();
                                    clearTimeout(timer);
                                    lastError = err_1;
                                    if (!(attempt < maxRetries && typeof navigator !== 'undefined' && navigator.onLine)) return [3 /*break*/, 5];
                                    return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, 600); })];
                                case 4:
                                    _b.sent();
                                    return [2 /*return*/, "continue"];
                                case 5: throw err_1;
                                case 6: return [2 /*return*/];
                            }
                        });
                    };
                    attempt = 0;
                    _a.label = 1;
                case 1:
                    if (!(attempt <= maxRetries)) return [3 /*break*/, 4];
                    return [5 /*yield**/, _loop_1(attempt)];
                case 2:
                    state_1 = _a.sent();
                    if (typeof state_1 === "object")
                        return [2 /*return*/, state_1.value];
                    _a.label = 3;
                case 3:
                    attempt++;
                    return [3 /*break*/, 1];
                case 4: throw lastError;
            }
        });
    });
}
function PlacMeldunekPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    // Dane ze źródeł Firestore + cache offline
    var _a = (0, react_1.useState)([]), sites = _a[0], setSites = _a[1];
    var _b = (0, react_1.useState)(types_1.DEFAULT_VENDOR_TILES), vendorTiles = _b[0], setVendorTiles = _b[1];
    var _c = (0, react_1.useState)([]), recentNotes = _c[0], setRecentNotes = _c[1];
    // Status sieci i kolejka offline (Dexie)
    var _d = (0, react_1.useState)(true), isOnline = _d[0], setIsOnline = _d[1];
    var _e = (0, react_1.useState)([]), pendingQueue = _e[0], setPendingQueue = _e[1];
    var _f = (0, react_1.useState)(false), isSyncingQueue = _f[0], setIsSyncingQueue = _f[1];
    var _g = (0, react_1.useState)(null), offlineFallbackReady = _g[0], setOfflineFallbackReady = _g[1];
    // Nawigacja kreatora (maszyna kroków + historia bez utraty danych)
    var _h = (0, react_1.useState)('WZ'), track = _h[0], setTrack = _h[1];
    var _j = (0, react_1.useState)('START_MODES'), step = _j[0], setStep = _j[1];
    var _k = (0, react_1.useState)([]), stepHistory = _k[0], setStepHistory = _k[1];
    var _l = (0, react_1.useState)(null), forcedQuestion = _l[0], setForcedQuestion = _l[1];
    var _m = (0, react_1.useState)(false), wzRefSkipped = _m[0], setWzRefSkipped = _m[1];
    // Data zdarzenia
    var _o = (0, react_1.useState)(function () { return getLocalDateStr(0); }), eventDate = _o[0], setEventDate = _o[1];
    var _p = (0, react_1.useState)(false), isDateEditorOpen = _p[0], setIsDateEditorOpen = _p[1];
    // Wybór budowy / hurtowni / trybu
    var _q = (0, react_1.useState)(''), siteSearch = _q[0], setSiteSearch = _q[1];
    var _r = (0, react_1.useState)(''), selectedSiteId = _r[0], setSelectedSiteId = _r[1];
    var _s = (0, react_1.useState)(''), siteHint = _s[0], setSiteHint = _s[1];
    var _t = (0, react_1.useState)([]), siteCandidates = _t[0], setSiteCandidates = _t[1];
    var _u = (0, react_1.useState)(''), vendorHint = _u[0], setVendorHint = _u[1];
    var _v = (0, react_1.useState)(null), vendorNipHint = _v[0], setVendorNipHint = _v[1];
    var _w = (0, react_1.useState)(false), customVendorMode = _w[0], setCustomVendorMode = _w[1];
    var _x = (0, react_1.useState)(''), purchaseMode = _x[0], setPurchaseMode = _x[1];
    var _y = (0, react_1.useState)(''), wzRef = _y[0], setWzRef = _y[1];
    // Zdjęcia wielostronicowe (WZ / Faktura papierowa / Paragon)
    var _z = (0, react_1.useState)([]), photoPages = _z[0], setPhotoPages = _z[1];
    var _0 = (0, react_1.useState)(false), isCompressingPhoto = _0[0], setIsCompressingPhoto = _0[1];
    var _1 = (0, react_1.useState)('WZ'), docPreviewType = _1[0], setDocPreviewType = _1[1];
    var _2 = (0, react_1.useState)([]), docPayloads = _2[0], setDocPayloads = _2[1];
    var _3 = (0, react_1.useState)(0), activeDocIdx = _3[0], setActiveDocIdx = _3[1];
    var _4 = (0, react_1.useState)(''), driverNoteComment = _4[0], setDriverNoteComment = _4[1];
    var _5 = (0, react_1.useState)(''), noteTargetDocNo = _5[0], setNoteTargetDocNo = _5[1];
    // Paragon
    var _6 = (0, react_1.useState)(null), receiptPreview = _6[0], setReceiptPreview = _6[1];
    var _7 = (0, react_1.useState)(null), receiptVoiceBlob = _7[0], setReceiptVoiceBlob = _7[1];
    // Ścieżka głosowa
    var _8 = (0, react_1.useState)(''), rawText = _8[0], setRawText = _8[1];
    var _9 = (0, react_1.useState)(''), manualItemInput = _9[0], setManualItemInput = _9[1];
    var _10 = (0, react_1.useState)(null), declaredLineCount = _10[0], setDeclaredLineCount = _10[1];
    var _11 = (0, react_1.useState)([]), parsedItems = _11[0], setParsedItems = _11[1];
    var _12 = (0, react_1.useState)(false), isRepairExpense = _12[0], setIsRepairExpense = _12[1];
    var _13 = (0, react_1.useState)(null), purposeNote = _13[0], setPurposeNote = _13[1];
    var _14 = (0, react_1.useState)(null), audioBlob = _14[0], setAudioBlob = _14[1];
    var _15 = (0, react_1.useState)(null), audioUrl = _15[0], setAudioUrl = _15[1];
    // Nagrywanie audio
    var _16 = (0, react_1.useState)(null), recordingContext = _16[0], setRecordingContext = _16[1];
    var _17 = (0, react_1.useState)(0), recordingSec = _17[0], setRecordingSec = _17[1];
    var _18 = (0, react_1.useState)(false), isParsingAi = _18[0], setIsParsingAi = _18[1];
    var mediaRecorderRef = (0, react_1.useRef)(null);
    var chunksRef = (0, react_1.useRef)([]);
    var timerRef = (0, react_1.useRef)(null);
    // Wysyłka i podsumowanie
    var _19 = (0, react_1.useState)(false), submitting = _19[0], setSubmitting = _19[1];
    var _20 = (0, react_1.useState)(null), submittedSummary = _20[0], setSubmittedSummary = _20[1];
    var _21 = (0, react_1.useState)(null), errorMsg = _21[0], setErrorMsg = _21[1];
    var driverName = [user === null || user === void 0 ? void 0 : user.firstName, user === null || user === void 0 ? void 0 : user.lastName].filter(Boolean).join(' ') || (user === null || user === void 0 ? void 0 : user.email) || 'Kierowca';
    var todayStr = (0, react_1.useMemo)(function () { return getLocalDateStr(0); }, []);
    var yesterdayStr = (0, react_1.useMemo)(function () { return getLocalDateStr(-1); }, []);
    var twoDaysAgoStr = (0, react_1.useMemo)(function () { return getLocalDateStr(-2); }, []);
    var refreshPendingQueue = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var items, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, (0, plac_offline_db_1.listPendingMeldunki)()];
                case 1:
                    items = _b.sent();
                    setPendingQueue(items);
                    return [3 /*break*/, 3];
                case 2:
                    _a = _b.sent();
                    setPendingQueue([]);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); }, []);
    var loadData = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var cachedSites, cachedVendors, q, snap, loaded, _a, vrSnap, dynamicVendors_2, merged, _loop_2, _i, dynamicVendors_1, dv, _b, resNotes, jsonNotes, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0: return [4 /*yield*/, (0, plac_offline_db_1.loadOfflineCache)('sites')];
                case 1:
                    cachedSites = _d.sent();
                    if (cachedSites && cachedSites.length > 0) {
                        setSites(cachedSites);
                    }
                    return [4 /*yield*/, (0, plac_offline_db_1.loadOfflineCache)('vendors')];
                case 2:
                    cachedVendors = _d.sent();
                    if (cachedVendors && cachedVendors.length > 0) {
                        setVendorTiles(cachedVendors);
                    }
                    if (typeof navigator !== 'undefined' && !navigator.onLine) {
                        return [2 /*return*/];
                    }
                    _d.label = 3;
                case 3:
                    _d.trys.push([3, 7, , 8]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, 'sites'), (0, firestore_1.orderBy)('name', 'asc'));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 4:
                    snap = _d.sent();
                    loaded = snap.docs.map(function (d) { return ({
                        id: d.id,
                        name: d.data().name || d.id,
                        location: d.data().location,
                    }); });
                    if (!(loaded.length > 0)) return [3 /*break*/, 6];
                    setSites(loaded);
                    return [4 /*yield*/, (0, plac_offline_db_1.saveOfflineCache)('sites', loaded)];
                case 5:
                    _d.sent();
                    _d.label = 6;
                case 6: return [3 /*break*/, 8];
                case 7:
                    _a = _d.sent();
                    return [3 /*break*/, 8];
                case 8:
                    _d.trys.push([8, 12, , 13]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, 'biuro_vendor_rules'))];
                case 9:
                    vrSnap = _d.sent();
                    dynamicVendors_2 = [];
                    vrSnap.docs.forEach(function (d) {
                        var data = d.data();
                        if (data.is_active === false)
                            return;
                        var name = (data.vendor_name_pattern || '').trim();
                        var nip = (data.vendor_nip || '').replace(/\D/g, '') || null;
                        if (name) {
                            dynamicVendors_2.push({ label: name, vendor_hint: name, vendor_nip_hint: nip });
                        }
                    });
                    if (!(dynamicVendors_2.length > 0)) return [3 /*break*/, 11];
                    merged = __spreadArray([], types_1.DEFAULT_VENDOR_TILES, true);
                    _loop_2 = function (dv) {
                        var existingIdx = merged.findIndex(function (m) {
                            return m.vendor_hint.toLowerCase().includes(dv.vendor_hint.toLowerCase()) ||
                                dv.vendor_hint.toLowerCase().includes(m.vendor_hint.toLowerCase());
                        });
                        if (existingIdx >= 0) {
                            if (!merged[existingIdx].vendor_nip_hint && dv.vendor_nip_hint) {
                                merged[existingIdx] = __assign(__assign({}, merged[existingIdx]), { vendor_nip_hint: dv.vendor_nip_hint });
                            }
                        }
                        else {
                            merged.push(dv);
                        }
                    };
                    for (_i = 0, dynamicVendors_1 = dynamicVendors_2; _i < dynamicVendors_1.length; _i++) {
                        dv = dynamicVendors_1[_i];
                        _loop_2(dv);
                    }
                    setVendorTiles(merged);
                    return [4 /*yield*/, (0, plac_offline_db_1.saveOfflineCache)('vendors', merged)];
                case 10:
                    _d.sent();
                    _d.label = 11;
                case 11: return [3 /*break*/, 13];
                case 12:
                    _b = _d.sent();
                    return [3 /*break*/, 13];
                case 13:
                    _d.trys.push([13, 16, , 17]);
                    return [4 /*yield*/, fetch('/api/biuro/driver-note')];
                case 14:
                    resNotes = _d.sent();
                    return [4 /*yield*/, resNotes.json()];
                case 15:
                    jsonNotes = _d.sent();
                    if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
                        setRecentNotes(jsonNotes.data.slice(0, 5));
                    }
                    return [3 /*break*/, 17];
                case 16:
                    _c = _d.sent();
                    return [3 /*break*/, 17];
                case 17: return [2 /*return*/];
            }
        });
    }); }, []);
    var syncSinglePendingItem = (0, react_1.useCallback)(function (item) { return __awaiter(_this, void 0, void 0, function () {
        var fd_1, res, json, fd, res, json, parseFd, parsedItemsFromVoice, finalTranscript, finalVendor, finalWzRef, finalDlc, finalRepair, finalPurpose, resParse, jsonParse, _a, noteFd, resNote, jsonNote;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!(item.mode === 'WZ_PHOTO' || item.mode === 'INVOICE_PHOTO')) return [3 /*break*/, 3];
                    fd_1 = new FormData();
                    item.image_blobs.forEach(function (blob, idx) {
                        fd_1.append('files', blob, getPageUploadName(blob, idx));
                    });
                    fd_1.append('explicitSiteId', item.site_id);
                    fd_1.append('explicitSiteName', item.site_name);
                    fd_1.append('explicitDocType', item.mode === 'INVOICE_PHOTO' ? 'FAKTURA' : 'WZ');
                    if (item.event_date)
                        fd_1.append('explicitEventDate', item.event_date);
                    if (item.wz_ref)
                        fd_1.append('explicitWzRef', item.wz_ref);
                    fd_1.append('driverConfirmedPhoto', 'true');
                    fd_1.append('driverName', item.driver_name);
                    if (item.driver_note_comment)
                        fd_1.append('driverNoteComment', item.driver_note_comment);
                    return [4 /*yield*/, fetchWithQuickRetry('/api/biuro/process-document', {
                            method: 'POST',
                            body: fd_1,
                        })];
                case 1:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 2:
                    json = _b.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Błąd synchronizacji dokumentu.');
                    }
                    return [2 /*return*/];
                case 3:
                    if (!(item.mode === 'PARAGON_PHOTO' || item.mode === 'PARAGON_VOICE')) return [3 /*break*/, 6];
                    fd = new FormData();
                    fd.append('siteId', item.site_id);
                    fd.append('siteName', item.site_name);
                    fd.append('eventDate', item.event_date);
                    fd.append('driverName', item.driver_name);
                    if (item.driver_note_comment)
                        fd.append('driverNoteComment', item.driver_note_comment);
                    if (item.raw_text)
                        fd.append('text', item.raw_text);
                    if (item.image_blobs.length > 0) {
                        fd.append('image', item.image_blobs[0], 'paragon.jpg');
                    }
                    if (item.audio_blob) {
                        fd.append('audio', item.audio_blob, 'paragon.webm');
                    }
                    return [4 /*yield*/, fetchWithQuickRetry('/api/plac/parse-receipt', {
                            method: 'POST',
                            body: fd,
                        })];
                case 4:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 5:
                    json = _b.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Błąd synchronizacji paragonu.');
                    }
                    return [2 /*return*/];
                case 6:
                    parseFd = new FormData();
                    parseFd.append('step', 'FULL');
                    parseFd.append('activeSites', JSON.stringify(sites));
                    parseFd.append('knownVendors', JSON.stringify(vendorTiles.map(function (v) { return v.vendor_hint; })));
                    if (item.audio_blob)
                        parseFd.append('audio', item.audio_blob, 'voice.webm');
                    if (item.raw_text)
                        parseFd.append('text', item.raw_text);
                    parsedItemsFromVoice = [];
                    finalTranscript = item.raw_text;
                    finalVendor = item.vendor_hint;
                    finalWzRef = item.wz_ref;
                    finalDlc = null;
                    finalRepair = false;
                    finalPurpose = null;
                    if (!(item.audio_blob || item.raw_text)) return [3 /*break*/, 11];
                    _b.label = 7;
                case 7:
                    _b.trys.push([7, 10, , 11]);
                    return [4 /*yield*/, fetchWithQuickRetry('/api/plac/driver-wizard-parse', {
                            method: 'POST',
                            body: parseFd,
                        })];
                case 8:
                    resParse = _b.sent();
                    return [4 /*yield*/, resParse.json()];
                case 9:
                    jsonParse = _b.sent();
                    if (resParse.ok && jsonParse.success) {
                        if (jsonParse.transcript)
                            finalTranscript = jsonParse.transcript;
                        if (!finalVendor && jsonParse.vendor_hint)
                            finalVendor = jsonParse.vendor_hint;
                        if (!finalWzRef && jsonParse.wz_ref)
                            finalWzRef = jsonParse.wz_ref;
                        if (Array.isArray(jsonParse.items))
                            parsedItemsFromVoice = jsonParse.items;
                        if (typeof jsonParse.declared_line_count === 'number') {
                            finalDlc = jsonParse.declared_line_count;
                        }
                        finalRepair = Boolean(jsonParse.is_repair_expense);
                        finalPurpose = jsonParse.purpose_note || null;
                    }
                    return [3 /*break*/, 11];
                case 10:
                    _a = _b.sent();
                    return [3 /*break*/, 11];
                case 11:
                    noteFd = new FormData();
                    if (item.audio_blob)
                        noteFd.append('audio', item.audio_blob, 'meldunek.webm');
                    noteFd.append('raw_text', finalTranscript || "Meldunek offline (".concat(item.site_name, ")"));
                    if (finalWzRef)
                        noteFd.append('wz_ref', finalWzRef);
                    noteFd.append('purchase_mode', item.mode === 'KSEF_VOICE' ? 'DIRECT_KSEF' : 'WZ_DELIVERY');
                    noteFd.append('driver_name', item.driver_name);
                    noteFd.append('event_date', item.event_date);
                    if (item.site_id)
                        noteFd.append('site_id', item.site_id);
                    if (item.site_name)
                        noteFd.append('site_name', item.site_name);
                    if (finalVendor)
                        noteFd.append('vendor_hint', finalVendor);
                    if (item.vendor_nip_hint)
                        noteFd.append('vendor_nip_hint', item.vendor_nip_hint);
                    if (finalDlc)
                        noteFd.append('declared_line_count', String(finalDlc));
                    if (parsedItemsFromVoice.length > 0) {
                        noteFd.append('pre_parsed_items', JSON.stringify(parsedItemsFromVoice));
                        noteFd.append('skip_ai', 'true');
                    }
                    if (finalRepair) {
                        noteFd.append('is_repair_expense', 'true');
                        if (finalPurpose)
                            noteFd.append('purpose_note', finalPurpose);
                    }
                    return [4 /*yield*/, fetchWithQuickRetry('/api/biuro/driver-note', {
                            method: 'POST',
                            body: noteFd,
                        })];
                case 12:
                    resNote = _b.sent();
                    return [4 /*yield*/, resNote.json()];
                case 13:
                    jsonNote = _b.sent();
                    if (!resNote.ok || !jsonNote.success) {
                        throw new Error(jsonNote.error || 'Błąd synchronizacji meldunku.');
                    }
                    return [2 /*return*/];
            }
        });
    }); }, [sites, vendorTiles]);
    var syncPendingQueue = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var current, anySuccess, _i, current_1, item, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (typeof navigator !== 'undefined' && !navigator.onLine)
                        return [2 /*return*/];
                    if (isSyncingQueue)
                        return [2 /*return*/];
                    return [4 /*yield*/, (0, plac_offline_db_1.listPendingMeldunki)()];
                case 1:
                    current = _a.sent();
                    if (current.length === 0)
                        return [2 /*return*/];
                    setIsSyncingQueue(true);
                    anySuccess = false;
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, , 16, 17]);
                    _i = 0, current_1 = current;
                    _a.label = 3;
                case 3:
                    if (!(_i < current_1.length)) return [3 /*break*/, 12];
                    item = current_1[_i];
                    if (typeof navigator !== 'undefined' && !navigator.onLine)
                        return [3 /*break*/, 12];
                    return [4 /*yield*/, (0, plac_offline_db_1.updatePendingMeldunekStatus)(item.id, 'SYNCING')];
                case 4:
                    _a.sent();
                    return [4 /*yield*/, refreshPendingQueue()];
                case 5:
                    _a.sent();
                    _a.label = 6;
                case 6:
                    _a.trys.push([6, 9, , 11]);
                    return [4 /*yield*/, syncSinglePendingItem(item)];
                case 7:
                    _a.sent();
                    return [4 /*yield*/, (0, plac_offline_db_1.removePendingMeldunek)(item.id)];
                case 8:
                    _a.sent();
                    anySuccess = true;
                    return [3 /*break*/, 11];
                case 9:
                    err_2 = _a.sent();
                    return [4 /*yield*/, (0, plac_offline_db_1.updatePendingMeldunekStatus)(item.id, 'ERROR', (err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd wysyłania')];
                case 10:
                    _a.sent();
                    return [3 /*break*/, 11];
                case 11:
                    _i++;
                    return [3 /*break*/, 3];
                case 12: return [4 /*yield*/, refreshPendingQueue()];
                case 13:
                    _a.sent();
                    if (!anySuccess) return [3 /*break*/, 15];
                    return [4 /*yield*/, loadData()];
                case 14:
                    _a.sent();
                    _a.label = 15;
                case 15: return [3 /*break*/, 17];
                case 16:
                    setIsSyncingQueue(false);
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    }); }, [isSyncingQueue, loadData, refreshPendingQueue, syncSinglePendingItem]);
    (0, react_1.useEffect)(function () {
        if (typeof window !== 'undefined') {
            setIsOnline(navigator.onLine);
            var onOnline_1 = function () {
                setIsOnline(true);
                void syncPendingQueue();
            };
            var onOffline_1 = function () { return setIsOnline(false); };
            window.addEventListener('online', onOnline_1);
            window.addEventListener('offline', onOffline_1);
            void loadData();
            void refreshPendingQueue().then(function () {
                if (navigator.onLine) {
                    void syncPendingQueue();
                }
            });
            return function () {
                window.removeEventListener('online', onOnline_1);
                window.removeEventListener('offline', onOffline_1);
            };
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    (0, react_1.useEffect)(function () {
        return function () {
            if (timerRef.current)
                clearInterval(timerRef.current);
            if (audioUrl)
                URL.revokeObjectURL(audioUrl);
        };
    }, [audioUrl]);
    var selectedSiteObj = sites.find(function (s) { return s.id === selectedSiteId; });
    var displaySiteName = (selectedSiteObj === null || selectedSiteObj === void 0 ? void 0 : selectedSiteObj.name) || siteHint || 'Brak budowy';
    var dateChipText = formatShortDateChip(eventDate, todayStr);
    var isCustomDate = eventDate !== todayStr;
    var resetAll = function () {
        setStep('START_MODES');
        setStepHistory([]);
        setForcedQuestion(null);
        setWzRefSkipped(false);
        setSelectedSiteId('');
        setSiteHint('');
        setSiteSearch('');
        setSiteCandidates([]);
        setVendorHint('');
        setVendorNipHint(null);
        setCustomVendorMode(false);
        setPurchaseMode('');
        setWzRef('');
        photoPages.forEach(function (p) { return URL.revokeObjectURL(p.previewUrl); });
        setPhotoPages([]);
        setDocPayloads([]);
        setActiveDocIdx(0);
        setDriverNoteComment('');
        setNoteTargetDocNo('');
        setReceiptPreview(null);
        setReceiptVoiceBlob(null);
        setRawText('');
        setManualItemInput('');
        setDeclaredLineCount(null);
        setParsedItems([]);
        setIsRepairExpense(false);
        setPurposeNote(null);
        setAudioBlob(null);
        if (audioUrl)
            URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
        setSubmittedSummary(null);
        setErrorMsg(null);
        setOfflineFallbackReady(null);
    };
    var pushStep = function (next) {
        setErrorMsg(null);
        setOfflineFallbackReady(null);
        setStepHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [step], false); });
        setStep(next);
    };
    var goBack = function () {
        setErrorMsg(null);
        setOfflineFallbackReady(null);
        if (recordingContext)
            stopRecording();
        if (stepHistory.length === 0) {
            resetAll();
            return;
        }
        var prevStep = stepHistory[stepHistory.length - 1];
        setStepHistory(function (prev) { return prev.slice(0, -1); });
        if (prevStep === 'START_MODES') {
            resetAll();
        }
        else {
            setStep(prevStep);
        }
    };
    // Dodawanie stron zdjęć z kompresją <canvas>
    var handleAddPhotoFiles = function (fileList, preset) { return __awaiter(_this, void 0, void 0, function () {
        var added_1, _i, _a, rawFile, compressed, previewUrl, err_3;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!fileList || fileList.length === 0)
                        return [2 /*return*/];
                    setIsCompressingPhoto(true);
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 6, 7, 8]);
                    added_1 = [];
                    _i = 0, _a = Array.from(fileList);
                    _b.label = 2;
                case 2:
                    if (!(_i < _a.length)) return [3 /*break*/, 5];
                    rawFile = _a[_i];
                    return [4 /*yield*/, (0, image_compress_1.compressPlacImage)(rawFile, preset)];
                case 3:
                    compressed = _b.sent();
                    previewUrl = URL.createObjectURL(compressed);
                    added_1.push({ file: compressed, previewUrl: previewUrl });
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5:
                    if (preset === 'RECEIPT') {
                        photoPages.forEach(function (p) { return URL.revokeObjectURL(p.previewUrl); });
                        setPhotoPages(added_1.slice(0, 1));
                    }
                    else {
                        setPhotoPages(function (prev) { return __spreadArray(__spreadArray([], prev, true), added_1, true); });
                    }
                    return [3 /*break*/, 8];
                case 6:
                    err_3 = _b.sent();
                    setErrorMsg((err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Nie udało się przygotować zdjęcia.');
                    return [3 /*break*/, 8];
                case 7:
                    setIsCompressingPhoto(false);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var handleRemovePhotoPage = function (idx) {
        setPhotoPages(function (prev) {
            var target = prev[idx];
            if (target)
                URL.revokeObjectURL(target.previewUrl);
            return prev.filter(function (_, i) { return i !== idx; });
        });
    };
    // Zapis do kolejki offline (Dexie) bez utraty zdjęć/nagrania
    var handleSaveToOfflineQueue = function (mode) { return __awaiter(_this, void 0, void 0, function () {
        var id, chosenSite, effectiveSiteName, pendingItem;
        var _a, _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    id = "OFF-".concat(Date.now().toString(36).toUpperCase(), "-").concat(Math.random().toString(36).slice(2, 6).toUpperCase());
                    chosenSite = sites.find(function (s) { return s.id === selectedSiteId; });
                    effectiveSiteName = (chosenSite === null || chosenSite === void 0 ? void 0 : chosenSite.name) || siteHint.trim() || 'Nie wybrano';
                    pendingItem = {
                        id: id,
                        mode: mode,
                        event_date: eventDate,
                        site_id: selectedSiteId,
                        site_name: effectiveSiteName,
                        wz_ref: wzRef.trim().toUpperCase(),
                        vendor_hint: vendorHint.trim(),
                        vendor_nip_hint: vendorNipHint,
                        raw_text: rawText.trim(),
                        driver_note_comment: driverNoteComment.trim(),
                        driver_name: driverName,
                        audio_blob: mode === 'PARAGON_VOICE' ? receiptVoiceBlob : audioBlob,
                        image_blobs: photoPages.map(function (p) { return p.file; }),
                        status: 'PENDING_SYNC',
                        error_msg: null,
                        created_at: new Date().toISOString(),
                    };
                    return [4 /*yield*/, (0, plac_offline_db_1.enqueuePendingMeldunek)(pendingItem)];
                case 1:
                    _d.sent();
                    return [4 /*yield*/, refreshPendingQueue()];
                case 2:
                    _d.sent();
                    setSubmittedSummary({
                        title: 'Zapisano w kolejce offline (IndexedDB)',
                        date: eventDate,
                        site: effectiveSiteName,
                        vendor: vendorHint.trim() ||
                            ((_c = (_b = (_a = docPayloads[0]) === null || _a === void 0 ? void 0 : _a.document) === null || _b === void 0 ? void 0 : _b.seller) === null || _c === void 0 ? void 0 : _c.name) ||
                            'Zostanie odczytany po powrocie sieci',
                        modeLabel: "Kolejka offline (".concat(mode, ")"),
                        wzRef: wzRef.trim() || undefined,
                        itemsText: "".concat(photoPages.length > 0 ? "".concat(photoPages.length, " str. zdj\u0119\u0107") : 'Nagranie / tekst', " \u2014 wy\u015Ble si\u0119 automatycznie po odzyskaniu zasi\u0119gu."),
                    });
                    setStep('DONE');
                    return [2 /*return*/];
            }
        });
    }); };
    // Odczyt zdjęcia WZ lub Faktury papierowej (previewOnly=true)
    var handleReadDocumentPreview = function (docType) { return __awaiter(_this, void 0, void 0, function () {
        var offlineMode, fd_2, res, json, rawDocs, normalizedDocs, err_4, actuallyOffline;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    if (!selectedSiteId) {
                        setErrorMsg('Najpierw wybierz budowę.');
                        return [2 /*return*/];
                    }
                    if (photoPages.length === 0) {
                        setErrorMsg('Dodaj przynajmniej 1 zdjęcie dokumentu.');
                        return [2 /*return*/];
                    }
                    offlineMode = docType === 'WZ' ? 'WZ_PHOTO' : 'INVOICE_PHOTO';
                    if (!isOnline) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Brak internetu — zapisz dokument w kolejce offline.');
                        return [2 /*return*/];
                    }
                    setIsParsingAi(true);
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    setDocPreviewType(docType);
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 4, 5, 6]);
                    fd_2 = new FormData();
                    photoPages.forEach(function (p, idx) {
                        fd_2.append('files', p.file, getPageUploadName(p.file, idx));
                    });
                    fd_2.append('previewOnly', 'true');
                    fd_2.append('explicitSiteId', selectedSiteId);
                    fd_2.append('explicitSiteName', displaySiteName);
                    fd_2.append('explicitDocType', docType);
                    if (eventDate)
                        fd_2.append('explicitEventDate', eventDate);
                    if (wzRef.trim())
                        fd_2.append('explicitWzRef', wzRef.trim());
                    return [4 /*yield*/, fetchWithQuickRetry('/api/biuro/process-document', {
                            method: 'POST',
                            body: fd_2,
                        }, 120000, 0)];
                case 2:
                    res = _c.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _c.sent();
                    if (!res.ok || !json.success || !json.data) {
                        throw new Error(json.error || 'Nie udało się odczytać dokumentu.');
                    }
                    rawDocs = __spreadArray([
                        json.data
                    ], (Array.isArray(json.extra_payloads) ? json.extra_payloads : []), true);
                    normalizedDocs = rawDocs.map(function (p, idx) {
                        var _a;
                        return (__assign(__assign({}, p), { document: __assign(__assign({}, p.document), { type: docType, number: (idx === 0 && wzRef.trim()) ? wzRef.trim() : ((_a = p.document) === null || _a === void 0 ? void 0 : _a.number) || null, target_site_hint: displaySiteName }) }));
                    });
                    setDocPayloads(normalizedDocs);
                    setActiveDocIdx(0);
                    if ((_b = (_a = normalizedDocs[0]) === null || _a === void 0 ? void 0 : _a.document) === null || _b === void 0 ? void 0 : _b.number)
                        setWzRef(normalizedDocs[0].document.number);
                    pushStep('DOC_PREVIEW');
                    return [3 /*break*/, 6];
                case 4:
                    err_4 = _c.sent();
                    actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
                    if (actuallyOffline) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Brak zasięgu. Zdjęcia zostały zachowane — zapisz je w kolejce offline, a wyślą się po powrocie sieci.');
                    }
                    else if (isNetworkFailure(err_4)) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Odczyt AI trwa dłużej niż zwykle lub przerwano połączenie. Możesz zapisać paczkę do kolejki albo spróbować ponownie.');
                    }
                    else {
                        setErrorMsg((err_4 === null || err_4 === void 0 ? void 0 : err_4.message) || 'Błąd odczytu dokumentu.');
                    }
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingAi(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Zatwierdzenie i wysyłka odczytanego WZ / Faktury do Biura (lub bez podglądu AI)
    var handleConfirmDocumentToBiuro = function () {
        var args_1 = [];
        for (var _i = 0; _i < arguments.length; _i++) {
            args_1[_i] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([], args_1, true), void 0, function (skipNote) {
            var offlineMode, effectiveComment, updatedPayloads, fd_3, effectiveWzRef, res, json, totalItemsCount, totalNetSum, err_5, actuallyOffline;
            var _a, _b, _c, _d;
            if (skipNote === void 0) { skipNote = false; }
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        if (!selectedSiteId || photoPages.length === 0)
                            return [2 /*return*/];
                        offlineMode = docPreviewType === 'WZ' ? 'WZ_PHOTO' : 'INVOICE_PHOTO';
                        if (!isOnline) {
                            setOfflineFallbackReady(offlineMode);
                            setErrorMsg('Brak połączenia z internetem — zapisz dokument w kolejce offline.');
                            return [2 /*return*/];
                        }
                        setSubmitting(true);
                        setErrorMsg(null);
                        setOfflineFallbackReady(null);
                        effectiveComment = skipNote ? '' : driverNoteComment.trim();
                        _e.label = 1;
                    case 1:
                        _e.trys.push([1, 5, 6, 7]);
                        updatedPayloads = docPayloads.map(function (p, idx) {
                            var _a, _b;
                            return (__assign(__assign({}, p), { document: __assign(__assign({}, p.document), { type: docPreviewType, number: idx === 0 && docPayloads.length === 1
                                        ? wzRef.trim() || ((_a = p.document) === null || _a === void 0 ? void 0 : _a.number) || null
                                        : ((_b = p.document) === null || _b === void 0 ? void 0 : _b.number) || null, target_site_hint: displaySiteName }) }));
                        });
                        fd_3 = new FormData();
                        photoPages.forEach(function (p, idx) {
                            fd_3.append('files', p.file, getPageUploadName(p.file, idx));
                        });
                        if (updatedPayloads.length > 0) {
                            fd_3.append('preParsedPayloads', JSON.stringify(updatedPayloads));
                        }
                        fd_3.append('explicitSiteId', selectedSiteId);
                        fd_3.append('explicitSiteName', displaySiteName);
                        fd_3.append('explicitDocType', docPreviewType);
                        if (eventDate)
                            fd_3.append('explicitEventDate', eventDate);
                        effectiveWzRef = updatedPayloads.length === 1
                            ? wzRef.trim() || ((_a = updatedPayloads[0]) === null || _a === void 0 ? void 0 : _a.document.number) || ''
                            : updatedPayloads.map(function (d) { return d.document.number; }).filter(Boolean).join(', ');
                        if (effectiveWzRef && updatedPayloads.length <= 1) {
                            fd_3.append('explicitWzRef', effectiveWzRef);
                        }
                        fd_3.append('driverConfirmedPhoto', 'true');
                        fd_3.append('driverName', driverName);
                        if (effectiveComment) {
                            fd_3.append('driverNoteComment', effectiveComment);
                            if (noteTargetDocNo) {
                                fd_3.append('driverNoteTargetDocNo', noteTargetDocNo);
                            }
                        }
                        return [4 /*yield*/, fetchWithQuickRetry('/api/biuro/process-document', {
                                method: 'POST',
                                body: fd_3,
                            }, 120000, 0)];
                    case 2:
                        res = _e.sent();
                        return [4 /*yield*/, res.json()];
                    case 3:
                        json = _e.sent();
                        if (!res.ok || !json.success) {
                            throw new Error(json.error || 'Nie udało się wysłać dokumentu do Biura.');
                        }
                        totalItemsCount = updatedPayloads.reduce(function (sum, d) { return sum + d.items.length; }, 0);
                        totalNetSum = updatedPayloads.reduce(function (sum, d) { var _a, _b; return sum + ((_b = (_a = d.totals) === null || _a === void 0 ? void 0 : _a.total_net) !== null && _b !== void 0 ? _b : 0); }, 0);
                        setSubmittedSummary({
                            title: updatedPayloads.length > 1
                                ? "".concat(updatedPayloads.length, " dokumenty (").concat(docPreviewType, ") wys\u0142ane do Biura")
                                : "".concat(docPreviewType === 'WZ' ? 'WZ' : 'Faktura', " wys\u0142ana do Biura (100% budowa)"),
                            date: ((_b = updatedPayloads[0]) === null || _b === void 0 ? void 0 : _b.document.issue_date) || eventDate,
                            site: displaySiteName,
                            vendor: ((_d = (_c = updatedPayloads[0]) === null || _c === void 0 ? void 0 : _c.document.seller) === null || _d === void 0 ? void 0 : _d.name) || 'Rozpoznawany przez Biuro AI',
                            modeLabel: docPreviewType === 'WZ'
                                ? "WZ (".concat(photoPages.length, " str.)")
                                : "Faktura papierowa (".concat(photoPages.length, " str.)"),
                            wzRef: effectiveWzRef || undefined,
                            itemsText: updatedPayloads.length > 0
                                ? "".concat(totalItemsCount, " poz. \u2022 Suma netto: ").concat(totalNetSum.toFixed(2), " z\u0142")
                                : "".concat(photoPages.length, " str. wys\u0142ane do przetworzenia w Biurze"),
                            extraNote: effectiveComment || undefined,
                        });
                        setStep('DONE');
                        return [4 /*yield*/, loadData()];
                    case 4:
                        _e.sent();
                        return [3 /*break*/, 7];
                    case 5:
                        err_5 = _e.sent();
                        actuallyOffline = typeof navigator !== 'undefined' && !navigator.onLine;
                        if (actuallyOffline || isNetworkFailure(err_5)) {
                            setOfflineFallbackReady(offlineMode);
                            setErrorMsg(actuallyOffline
                                ? 'Brak zasięgu podczas wysyłki. Zdjęcia są bezpieczne — zapisz je w kolejce offline.'
                                : 'Wysyłka trwała zbyt długo lub przerwano połączenie. Możesz zapisać paczkę w kolejce offline.');
                        }
                        else {
                            setErrorMsg((err_5 === null || err_5 === void 0 ? void 0 : err_5.message) || 'Błąd wysyłki do Biura.');
                        }
                        return [3 /*break*/, 7];
                    case 6:
                        setSubmitting(false);
                        return [7 /*endfinally*/];
                    case 7: return [2 /*return*/];
                }
            });
        });
    };
    // Ścieżka C: Odczyt Paragonu (zdjęcie lub głos) -> PARAGON_PREVIEW
    var handleReadReceiptPreview = function (opts) { return __awaiter(_this, void 0, void 0, function () {
        var mode, fd, res, json, err_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSiteId) {
                        setErrorMsg('Najpierw wybierz budowę.');
                        return [2 /*return*/];
                    }
                    mode = photoPages.length > 0 ? 'PARAGON_PHOTO' : 'PARAGON_VOICE';
                    if (!isOnline) {
                        setOfflineFallbackReady(mode);
                        setErrorMsg('Brak zasięgu — zapisz paragon w kolejce offline.');
                        return [2 /*return*/];
                    }
                    setIsParsingAi(true);
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    fd = new FormData();
                    fd.append('previewOnly', 'true');
                    fd.append('siteId', selectedSiteId);
                    fd.append('siteName', displaySiteName);
                    fd.append('eventDate', eventDate);
                    if (photoPages.length > 0) {
                        fd.append('image', photoPages[0].file, 'paragon.jpg');
                    }
                    if (opts.audio) {
                        fd.append('audio', opts.audio, 'paragon.webm');
                    }
                    if (opts.textOnly || driverNoteComment.trim()) {
                        fd.append('text', [opts.textOnly, driverNoteComment.trim()].filter(Boolean).join(' • '));
                    }
                    return [4 /*yield*/, fetchWithQuickRetry('/api/plac/parse-receipt', {
                            method: 'POST',
                            body: fd,
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success || !json.data) {
                        throw new Error(json.error || 'Nie udało się odczytać paragonu.');
                    }
                    setReceiptPreview(json.data);
                    if (json.data.transcript && !driverNoteComment.trim()) {
                        setDriverNoteComment(json.data.transcript);
                    }
                    pushStep('PARAGON_PREVIEW');
                    return [3 /*break*/, 6];
                case 4:
                    err_6 = _a.sent();
                    if (isNetworkFailure(err_6)) {
                        setOfflineFallbackReady(mode);
                        setErrorMsg('Brak połączenia z internetem. Zapisz paragon w kolejce offline.');
                    }
                    else {
                        setErrorMsg((err_6 === null || err_6 === void 0 ? void 0 : err_6.message) || 'Błąd odczytu paragonu.');
                    }
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingAi(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleConfirmReceipt = function () { return __awaiter(_this, void 0, void 0, function () {
        var mode, fd, res, json, err_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSiteId || !receiptPreview)
                        return [2 /*return*/];
                    mode = photoPages.length > 0 ? 'PARAGON_PHOTO' : 'PARAGON_VOICE';
                    if (!isOnline) {
                        setOfflineFallbackReady(mode);
                        setErrorMsg('Brak internetu — zapisz paragon w kolejce offline.');
                        return [2 /*return*/];
                    }
                    setSubmitting(true);
                    setErrorMsg(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    fd = new FormData();
                    fd.append('siteId', selectedSiteId);
                    fd.append('siteName', displaySiteName);
                    fd.append('eventDate', eventDate);
                    fd.append('driverName', driverName);
                    if (driverNoteComment.trim())
                        fd.append('driverNoteComment', driverNoteComment.trim());
                    if (photoPages.length > 0)
                        fd.append('image', photoPages[0].file, 'paragon.jpg');
                    fd.append('preParsed', JSON.stringify(receiptPreview));
                    return [4 /*yield*/, fetchWithQuickRetry('/api/plac/parse-receipt', {
                            method: 'POST',
                            body: fd,
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Błąd zapisu paragonu.');
                    }
                    setSubmittedSummary({
                        title: 'Paragon wysłany do akceptacji Konserwatora i podglądu Biura',
                        date: eventDate,
                        site: displaySiteName,
                        vendor: receiptPreview.vendor_name || 'Sklep / Punkt',
                        modeLabel: "Paragon (".concat(receiptPreview.category, ")"),
                        itemsText: "".concat(receiptPreview.description, " \u2022 ").concat(receiptPreview.amount_gross.toFixed(2), " z\u0142 brutto"),
                        extraNote: driverNoteComment.trim() || undefined,
                    });
                    setStep('DONE');
                    return [4 /*yield*/, loadData()];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 7];
                case 5:
                    err_7 = _a.sent();
                    if (isNetworkFailure(err_7)) {
                        setOfflineFallbackReady(mode);
                        setErrorMsg('Zerwano połączenie. Zapisz paragon w kolejce offline.');
                    }
                    else {
                        setErrorMsg((err_7 === null || err_7 === void 0 ? void 0 : err_7.message) || 'Błąd wysyłania paragonu.');
                    }
                    return [3 /*break*/, 7];
                case 6:
                    setSubmitting(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var matchVendorTile = function (hint) {
        var lower = hint.toLowerCase();
        return vendorTiles.find(function (v) {
            return v.vendor_hint.toLowerCase().includes(lower) ||
                lower.includes(v.vendor_hint.toLowerCase()) ||
                v.vendor_hint
                    .toLowerCase()
                    .split(/[/,\s-]+/)
                    .some(function (tok) { return tok.length >= 4 && lower.includes(tok); });
        });
    };
    var isSiteCertain = Boolean(selectedSiteId) || (Boolean(siteHint.trim()) && siteCandidates.length <= 1);
    var isSiteAmbiguous = !selectedSiteId && siteCandidates.length > 1;
    var isVendorOk = Boolean(vendorHint.trim());
    var isModeOk = purchaseMode === 'DIRECT_KSEF' || purchaseMode === 'WZ_DELIVERY';
    var getNextMissingVoiceQuestion = function (opts) {
        var _a, _b, _c, _d, _e, _f, _g;
        var sc = (_a = opts === null || opts === void 0 ? void 0 : opts.siteCertain) !== null && _a !== void 0 ? _a : isSiteCertain;
        var sa = (_b = opts === null || opts === void 0 ? void 0 : opts.siteAmbiguous) !== null && _b !== void 0 ? _b : isSiteAmbiguous;
        var vo = (_c = opts === null || opts === void 0 ? void 0 : opts.vendorOk) !== null && _c !== void 0 ? _c : isVendorOk;
        var mo = (_d = opts === null || opts === void 0 ? void 0 : opts.modeOk) !== null && _d !== void 0 ? _d : isModeOk;
        var mv = (_e = opts === null || opts === void 0 ? void 0 : opts.modeVal) !== null && _e !== void 0 ? _e : purchaseMode;
        var wr = (_f = opts === null || opts === void 0 ? void 0 : opts.wzRefVal) !== null && _f !== void 0 ? _f : wzRef;
        var ws = (_g = opts === null || opts === void 0 ? void 0 : opts.wzSkippedVal) !== null && _g !== void 0 ? _g : wzRefSkipped;
        if (!sc || sa)
            return 'site';
        if (!vo)
            return 'vendor';
        if (!mo)
            return 'mode';
        if (mv === 'WZ_DELIVERY' && !wr.trim() && !ws)
            return 'wz_ref';
        return null;
    };
    var callWizardParse = function (opts) { return __awaiter(_this, void 0, void 0, function () {
        var offlineMode, fd, res, json_1, extractedNo_1, nextSiteId, nextSiteHint, nextCandidates, cands, nextVendor, matchedTile, nextMode, nextWzRef, nextSiteCertain, nextSiteAmbiguous, missing, err_8;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    offlineMode = purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE';
                    if (!isOnline && (opts.stepMode === 'FULL' || opts.stepMode === 'FOLLOWUP')) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Brak internetu — możesz zapisać nagranie w kolejce offline.');
                        return [2 /*return*/];
                    }
                    setIsParsingAi(true);
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    fd = new FormData();
                    fd.append('step', opts.stepMode === 'FULL' ? 'FULL' : 'FOLLOWUP');
                    fd.append('activeSites', JSON.stringify(sites));
                    fd.append('knownVendors', JSON.stringify(vendorTiles.map(function (v) { return v.vendor_hint; })));
                    if (opts.stepMode !== 'FULL') {
                        fd.append('currentDraft', JSON.stringify({
                            site_id: selectedSiteId || null,
                            site_hint: siteHint || null,
                            vendor_hint: vendorHint || null,
                            purchase_mode: purchaseMode || null,
                            wz_ref: wzRef || null,
                            declared_line_count: declaredLineCount,
                            items: parsedItems,
                            is_repair_expense: isRepairExpense,
                            purpose_note: purposeNote,
                        }));
                    }
                    if (opts.blob)
                        fd.append('audio', opts.blob, 'voice.webm');
                    if (opts.text)
                        fd.append('text', opts.text);
                    return [4 /*yield*/, fetchWithQuickRetry('/api/plac/driver-wizard-parse', {
                            method: 'POST',
                            body: fd,
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json_1 = _b.sent();
                    if (!res.ok || !json_1.success) {
                        throw new Error(json_1.error || 'Nie udało się przeanalizować nagrania.');
                    }
                    if (opts.stepMode === 'WZ_REF' || opts.stepMode === 'DOC_NUMBER_VOICE') {
                        extractedNo_1 = json_1.wz_ref || ((_a = json_1.transcript) === null || _a === void 0 ? void 0 : _a.toUpperCase().trim()) || '';
                        if (extractedNo_1) {
                            setWzRef(extractedNo_1);
                            if (opts.stepMode === 'DOC_NUMBER_VOICE' && docPayloads.length > 0) {
                                setDocPayloads(function (prev) {
                                    return prev.map(function (d, i) {
                                        return i === activeDocIdx ? __assign(__assign({}, d), { document: __assign(__assign({}, d.document), { number: extractedNo_1 }) }) : d;
                                    });
                                });
                            }
                        }
                        return [2 /*return*/];
                    }
                    if (opts.stepMode === 'DOC_NOTE_VOICE') {
                        if (json_1.transcript) {
                            setDriverNoteComment(function (prev) {
                                return prev.trim() ? "".concat(prev.trim(), " \u2022 ").concat(json_1.transcript) : json_1.transcript;
                            });
                        }
                        return [2 /*return*/];
                    }
                    nextSiteId = selectedSiteId;
                    nextSiteHint = siteHint;
                    nextCandidates = siteCandidates;
                    cands = Array.isArray(json_1.site_candidates) ? json_1.site_candidates : [];
                    if (json_1.site_id && !selectedSiteId) {
                        nextSiteId = json_1.site_id;
                        nextSiteHint = json_1.site_hint || '';
                        nextCandidates = [];
                    }
                    else if (json_1.site_id && opts.stepMode === 'FULL') {
                        nextSiteId = json_1.site_id;
                        nextSiteHint = json_1.site_hint || '';
                        nextCandidates = [];
                    }
                    else if (cands.length > 1 && !selectedSiteId) {
                        nextSiteHint = json_1.site_hint || '';
                        nextCandidates = cands;
                    }
                    else if (json_1.site_hint && !selectedSiteId) {
                        nextSiteHint = json_1.site_hint;
                    }
                    setSelectedSiteId(nextSiteId);
                    setSiteHint(nextSiteHint);
                    setSiteCandidates(nextCandidates);
                    nextVendor = vendorHint;
                    if (json_1.vendor_hint) {
                        matchedTile = matchVendorTile(json_1.vendor_hint);
                        nextVendor = matchedTile ? matchedTile.vendor_hint : json_1.vendor_hint;
                        setVendorHint(nextVendor);
                        setVendorNipHint((matchedTile === null || matchedTile === void 0 ? void 0 : matchedTile.vendor_nip_hint) || null);
                    }
                    nextMode = purchaseMode;
                    if (json_1.purchase_mode === 'DIRECT_KSEF' || json_1.purchase_mode === 'WZ_DELIVERY') {
                        nextMode = json_1.purchase_mode;
                        setPurchaseMode(nextMode);
                    }
                    nextWzRef = wzRef;
                    if (json_1.wz_ref) {
                        nextWzRef = json_1.wz_ref;
                        setWzRef(nextWzRef);
                    }
                    if (json_1.transcript) {
                        setRawText(function (prev) {
                            return opts.stepMode === 'FOLLOWUP' && prev.trim()
                                ? "".concat(prev.trim(), " \u2022 ").concat(json_1.transcript)
                                : json_1.transcript;
                        });
                    }
                    if (typeof json_1.declared_line_count === 'number' && json_1.declared_line_count > 0) {
                        setDeclaredLineCount(json_1.declared_line_count);
                    }
                    if (Array.isArray(json_1.items)) {
                        setParsedItems(json_1.items);
                    }
                    if (typeof json_1.is_repair_expense === 'boolean') {
                        setIsRepairExpense(function (prev) { return prev || json_1.is_repair_expense; });
                    }
                    if (json_1.purpose_note) {
                        setPurposeNote(json_1.purpose_note);
                    }
                    setForcedQuestion(null);
                    nextSiteCertain = Boolean(nextSiteId) || (Boolean(nextSiteHint.trim()) && nextCandidates.length <= 1);
                    nextSiteAmbiguous = !nextSiteId && nextCandidates.length > 1;
                    missing = getNextMissingVoiceQuestion({
                        siteCertain: nextSiteCertain,
                        siteAmbiguous: nextSiteAmbiguous,
                        vendorOk: Boolean(nextVendor.trim()),
                        modeOk: nextMode === 'DIRECT_KSEF' || nextMode === 'WZ_DELIVERY',
                        modeVal: nextMode,
                        wzRefVal: nextWzRef,
                    });
                    if (opts.stepMode === 'FULL') {
                        pushStep(missing ? 'VOICE_QUESTION' : 'VOICE_SUMMARY');
                    }
                    else if (missing) {
                        setStep('VOICE_QUESTION');
                    }
                    else {
                        setStep('VOICE_SUMMARY');
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_8 = _b.sent();
                    if (isNetworkFailure(err_8)) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Brak zasięgu lub błąd sieci. Nagranie jest zapisane — zapisz je w kolejce offline.');
                    }
                    else {
                        setErrorMsg((err_8 === null || err_8 === void 0 ? void 0 : err_8.message) || 'Błąd analizy AI.');
                    }
                    return [3 /*break*/, 6];
                case 5:
                    setIsParsingAi(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var startRecording = function (ctx) { return __awaiter(_this, void 0, void 0, function () {
        var stream_1, recorder_1, _a;
        var _this = this;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, navigator.mediaDevices.getUserMedia({ audio: true })];
                case 2:
                    stream_1 = _b.sent();
                    recorder_1 = new MediaRecorder(stream_1);
                    chunksRef.current = [];
                    recorder_1.ondataavailable = function (e) {
                        if (e.data.size > 0)
                            chunksRef.current.push(e.data);
                    };
                    recorder_1.onstop = function () { return __awaiter(_this, void 0, void 0, function () {
                        var blob;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    blob = new Blob(chunksRef.current, { type: recorder_1.mimeType || 'audio/webm' });
                                    stream_1.getTracks().forEach(function (t) { return t.stop(); });
                                    if (!(ctx === 'PARAGON_VOICE')) return [3 /*break*/, 2];
                                    setReceiptVoiceBlob(blob);
                                    return [4 /*yield*/, handleReadReceiptPreview({ audio: blob })];
                                case 1:
                                    _a.sent();
                                    return [2 /*return*/];
                                case 2:
                                    if (ctx === 'START' || ctx === 'FOLLOWUP') {
                                        setAudioBlob(blob);
                                        setAudioUrl(function (prev) {
                                            if (prev)
                                                URL.revokeObjectURL(prev);
                                            return URL.createObjectURL(blob);
                                        });
                                    }
                                    return [4 /*yield*/, callWizardParse({
                                            stepMode: ctx === 'START' ? 'FULL' : ctx,
                                            blob: blob,
                                        })];
                                case 3:
                                    _a.sent();
                                    return [2 /*return*/];
                            }
                        });
                    }); };
                    mediaRecorderRef.current = recorder_1;
                    recorder_1.start();
                    setRecordingContext(ctx);
                    setRecordingSec(0);
                    if (timerRef.current)
                        clearInterval(timerRef.current);
                    timerRef.current = setInterval(function () { return setRecordingSec(function (s) { return s + 1; }); }, 1000);
                    return [3 /*break*/, 4];
                case 3:
                    _a = _b.sent();
                    setErrorMsg('Brak dostępu do mikrofonu. Możesz użyć wpisu ręcznego lub aparatu.');
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var stopRecording = function () {
        if (mediaRecorderRef.current && recordingContext) {
            mediaRecorderRef.current.stop();
        }
        setRecordingContext(null);
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    };
    var handleAddManualItem = function (nameToAdd) {
        var cleaned = nameToAdd.trim();
        if (!cleaned)
            return;
        setParsedItems(function (prev) { return __spreadArray(__spreadArray([], prev, true), [{ name: cleaned, quantity: null, unit: null }], false); });
        setManualItemInput('');
    };
    var handleSubmitVoiceNote = function () { return __awaiter(_this, void 0, void 0, function () {
        var offlineMode, chosenSite, effectiveSiteName, finalItems, fallbackRawText, fd, resNote, jsonNote, err_9;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!isSiteCertain || !isModeOk) {
                        setErrorMsg('Wybierz budowę oraz tryb dokumentu (WZ lub Faktura KSeF).');
                        return [2 /*return*/];
                    }
                    offlineMode = purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE';
                    if (!isOnline) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Brak internetu — zapisz meldunek w kolejce offline.');
                        return [2 /*return*/];
                    }
                    setSubmitting(true);
                    setErrorMsg(null);
                    setOfflineFallbackReady(null);
                    chosenSite = sites.find(function (s) { return s.id === selectedSiteId; });
                    effectiveSiteName = (chosenSite === null || chosenSite === void 0 ? void 0 : chosenSite.name) || siteHint.trim() || null;
                    finalItems = manualItemInput.trim() &&
                        !parsedItems.some(function (i) { return i.name.toLowerCase() === manualItemInput.trim().toLowerCase(); })
                        ? __spreadArray(__spreadArray([], parsedItems, true), [{ name: manualItemInput.trim(), quantity: null, unit: null }], false) : parsedItems;
                    fallbackRawText = rawText.trim() ||
                        [
                            effectiveSiteName ? "na ".concat(effectiveSiteName) : '',
                            vendorHint.trim() ? "w ".concat(vendorHint.trim()) : '',
                            purchaseMode === 'DIRECT_KSEF' ? 'faktura KSeF' : 'na WZ',
                            finalItems.length > 0 ? finalItems.map(function (i) { return i.name; }).join(', ') : '',
                        ]
                            .filter(Boolean)
                            .join(', ');
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    fd = new FormData();
                    if (audioBlob)
                        fd.append('audio', audioBlob, 'meldunek.webm');
                    fd.append('raw_text', fallbackRawText);
                    if (wzRef.trim())
                        fd.append('wz_ref', wzRef.trim());
                    fd.append('purchase_mode', purchaseMode);
                    fd.append('driver_name', driverName);
                    fd.append('event_date', eventDate);
                    if (selectedSiteId)
                        fd.append('site_id', selectedSiteId);
                    if (effectiveSiteName)
                        fd.append('site_name', effectiveSiteName);
                    if (vendorHint.trim())
                        fd.append('vendor_hint', vendorHint.trim());
                    if (vendorNipHint)
                        fd.append('vendor_nip_hint', vendorNipHint);
                    if (declaredLineCount)
                        fd.append('declared_line_count', String(declaredLineCount));
                    fd.append('pre_parsed_items', JSON.stringify(finalItems));
                    fd.append('skip_ai', 'true');
                    if (isRepairExpense)
                        fd.append('is_repair_expense', 'true');
                    if (purposeNote)
                        fd.append('purpose_note', purposeNote);
                    return [4 /*yield*/, fetchWithQuickRetry('/api/biuro/driver-note', {
                            method: 'POST',
                            body: fd,
                        })];
                case 2:
                    resNote = _a.sent();
                    return [4 /*yield*/, resNote.json()];
                case 3:
                    jsonNote = _a.sent();
                    if (!resNote.ok || !jsonNote.success) {
                        throw new Error(jsonNote.error || 'Błąd zapisu meldunku.');
                    }
                    setSubmittedSummary({
                        title: 'Meldunek wysłany do Biura AI!',
                        date: eventDate,
                        site: effectiveSiteName || 'Nie podano',
                        vendor: vendorHint.trim() || 'Nie podano',
                        modeLabel: purchaseMode === 'DIRECT_KSEF' ? 'Faktura KSeF' : 'Na WZ',
                        wzRef: wzRef.trim() || undefined,
                        itemsText: finalItems.length > 0
                            ? finalItems
                                .map(function (i) { return (i.quantity ? "".concat(i.quantity, " ").concat(i.unit || 'szt', " ").concat(i.name) : i.name); })
                                .join(', ')
                            : 'Bez szczegółów towaru',
                    });
                    setStep('DONE');
                    return [4 /*yield*/, loadData()];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 7];
                case 5:
                    err_9 = _a.sent();
                    if (isNetworkFailure(err_9)) {
                        setOfflineFallbackReady(offlineMode);
                        setErrorMsg('Zerwano połączenie. Zapisz meldunek w kolejce offline.');
                    }
                    else {
                        setErrorMsg((err_9 === null || err_9 === void 0 ? void 0 : err_9.message) || 'Wystąpił błąd podczas wysyłania.');
                    }
                    return [3 /*break*/, 7];
                case 6:
                    setSubmitting(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    // Wyliczenie etykiety ścieżki oraz postępu "N z M"
    var _22 = (0, react_1.useMemo)(function () {
        if (step === 'START_MODES' || step === 'DONE') {
            return { trackLabel: 'Meldunek Zakupu', stepNumber: 0, totalSteps: 0 };
        }
        if (track === 'WZ') {
            if (step === 'SITE_PICKER')
                return { trackLabel: 'Mam WZ', stepNumber: 1, totalSteps: 5 };
            if (step === 'INPUT_METHOD_CHOICE')
                return { trackLabel: 'Mam WZ', stepNumber: 2, totalSteps: 5 };
            if (step === 'PHOTO_CAPTURE')
                return { trackLabel: 'Mam WZ', stepNumber: 3, totalSteps: 5 };
            if (step === 'DOC_PREVIEW')
                return { trackLabel: 'Mam WZ', stepNumber: 4, totalSteps: 5 };
            if (step === 'DOC_VOICE_NOTE')
                return { trackLabel: 'Mam WZ', stepNumber: 5, totalSteps: 5 };
            if (step === 'VOICE_SPEAK')
                return { trackLabel: 'Zgłoszenie głosem', stepNumber: 2, totalSteps: 4 };
            if (step === 'VOICE_QUESTION')
                return { trackLabel: 'Zgłoszenie głosem', stepNumber: 3, totalSteps: 4 };
            if (step === 'VOICE_SUMMARY')
                return { trackLabel: 'Zgłoszenie głosem', stepNumber: 4, totalSteps: 4 };
        }
        if (track === 'INVOICE') {
            if (step === 'INVOICE_CHOICE')
                return { trackLabel: 'Faktura', stepNumber: 1, totalSteps: 4 };
            if (step === 'SITE_PICKER')
                return { trackLabel: 'Faktura', stepNumber: 2, totalSteps: 5 };
            if (step === 'PHOTO_CAPTURE')
                return { trackLabel: 'Faktura', stepNumber: 3, totalSteps: 5 };
            if (step === 'DOC_PREVIEW')
                return { trackLabel: 'Faktura', stepNumber: 4, totalSteps: 5 };
            if (step === 'DOC_VOICE_NOTE')
                return { trackLabel: 'Faktura', stepNumber: 5, totalSteps: 5 };
            if (step === 'VOICE_SPEAK')
                return { trackLabel: 'Faktura KSeF', stepNumber: 2, totalSteps: 4 };
            if (step === 'VOICE_QUESTION')
                return { trackLabel: 'Faktura KSeF', stepNumber: 3, totalSteps: 4 };
            if (step === 'VOICE_SUMMARY')
                return { trackLabel: 'Faktura KSeF', stepNumber: 4, totalSteps: 4 };
        }
        if (track === 'PARAGON') {
            if (step === 'SITE_PICKER')
                return { trackLabel: 'Paragon', stepNumber: 1, totalSteps: 4 };
            if (step === 'PARAGON_INPUT' || step === 'PHOTO_CAPTURE')
                return { trackLabel: 'Paragon', stepNumber: 2, totalSteps: 4 };
            if (step === 'PARAGON_PREVIEW')
                return { trackLabel: 'Paragon', stepNumber: 3, totalSteps: 4 };
            if (step === 'PARAGON_CATEGORY')
                return { trackLabel: 'Paragon', stepNumber: 4, totalSteps: 4 };
        }
        return { trackLabel: 'Meldunek', stepNumber: 1, totalSteps: 4 };
    }, [step, track]), trackLabel = _22.trackLabel, stepNumber = _22.stepNumber, totalSteps = _22.totalSteps;
    var activeMissingKind = forcedQuestion || getNextMissingVoiceQuestion() || 'site';
    var advanceAfterVoiceAnswer = function (override) {
        if (forcedQuestion) {
            setForcedQuestion(null);
            setStep('VOICE_SUMMARY');
            return;
        }
        var nextMissing = getNextMissingVoiceQuestion(override);
        if (!nextMissing) {
            setStep('VOICE_SUMMARY');
        }
    };
    var showSiteBadge = Boolean(selectedSiteId) &&
        step !== 'START_MODES' &&
        step !== 'SITE_PICKER' &&
        step !== 'DONE';
    return (<WizardShell_1.WizardShell isStart={step === 'START_MODES'} trackLabel={trackLabel} stepNumber={stepNumber} totalSteps={totalSteps} onBack={goBack} siteName={displaySiteName} showSiteBadge={showSiteBadge} onChangeSite={step === 'VOICE_SUMMARY'
            ? function () {
                setForcedQuestion('site');
                setStep('VOICE_QUESTION');
            }
            : step !== 'DOC_PREVIEW' && step !== 'DOC_VOICE_NOTE'
                ? function () { return pushStep('SITE_PICKER'); }
                : undefined} isOnline={isOnline} pendingQueue={pendingQueue} isSyncingQueue={isSyncingQueue} onSyncQueue={function () { return void syncPendingQueue(); }} eventDate={eventDate} dateChipText={dateChipText} isCustomDate={isCustomDate} isDateEditorOpen={isDateEditorOpen} onToggleDateEditor={function () { return setIsDateEditorOpen(function (v) { return !v; }); }} onSelectDate={function (d) {
            setEventDate(d);
            setIsDateEditorOpen(false);
        }} todayStr={todayStr} yesterdayStr={yesterdayStr} twoDaysAgoStr={twoDaysAgoStr} errorMsg={errorMsg} onClearError={function () { return setErrorMsg(null); }} offlineFallbackReady={offlineFallbackReady} onSaveOfflineFallback={function (m) { return void handleSaveToOfflineQueue(m); }}>
      {step === 'START_MODES' && (<StartModesStep_1.StartModesStep onSelectWz={function () {
                setTrack('WZ');
                setPurchaseMode('WZ_DELIVERY');
                setDocPreviewType('WZ');
                pushStep('SITE_PICKER');
            }} onSelectInvoice={function () {
                setTrack('INVOICE');
                setPurchaseMode('DIRECT_KSEF');
                setDocPreviewType('FAKTURA');
                pushStep('INVOICE_CHOICE');
            }} onSelectParagon={function () {
                setTrack('PARAGON');
                pushStep('SITE_PICKER');
            }} pendingQueue={pendingQueue} isOnline={isOnline} isSyncingQueue={isSyncingQueue} onSyncQueue={function () { return void syncPendingQueue(); }} recentNotes={recentNotes} onDeleteNote={function (noteId) { return __awaiter(_this, void 0, void 0, function () {
                var res, _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            if (!confirm('Usunąć ten meldunek z historii?'))
                                return [2 /*return*/];
                            _b.label = 1;
                        case 1:
                            _b.trys.push([1, 3, , 4]);
                            return [4 /*yield*/, fetch("/api/biuro/driver-note?id=".concat(encodeURIComponent(noteId)), {
                                    method: 'DELETE',
                                })];
                        case 2:
                            res = _b.sent();
                            if (res.ok) {
                                setRecentNotes(function (prev) { return prev.filter(function (n) { return n.id !== noteId; }); });
                            }
                            return [3 /*break*/, 4];
                        case 3:
                            _a = _b.sent();
                            return [3 /*break*/, 4];
                        case 4: return [2 /*return*/];
                    }
                });
            }); }}/>)}

      {step === 'INVOICE_CHOICE' && (<ChoiceSteps_1.InvoiceChoiceStep onSelectKsef={function () {
                setPurchaseMode('DIRECT_KSEF');
                pushStep('VOICE_SPEAK');
            }} onSelectPaper={function () {
                setDocPreviewType('FAKTURA');
                pushStep('SITE_PICKER');
            }}/>)}

      {step === 'SITE_PICKER' && (<SitePickerStep_1.SitePickerStep sites={sites} recentNotes={recentNotes} selectedSiteId={selectedSiteId} siteSearch={siteSearch} onSiteSearchChange={setSiteSearch} onSelectSite={function (s) {
                setSelectedSiteId(s.id);
                setSiteHint(s.name);
                setSiteCandidates([]);
            }} onNext={function () {
                if (track === 'WZ')
                    pushStep('INPUT_METHOD_CHOICE');
                else if (track === 'INVOICE')
                    pushStep('PHOTO_CAPTURE');
                else
                    pushStep('PARAGON_INPUT');
            }} accent={track === 'INVOICE' ? 'sky' : track === 'PARAGON' ? 'amber' : 'emerald'}/>)}

      {step === 'INPUT_METHOD_CHOICE' && (<ChoiceSteps_1.InputMethodChoiceStep title="Zdjęcie czy głos?" subtitle="Wybierz najwygodniejszy sposób dla WZ" photoLabel="Zrób zdjęcie" photoDesc="Najszybciej. AI odczyta kartkę." voiceLabel="Powiedz głosem" voiceDesc="Gdy nie masz kartki pod ręką." accent="emerald" onChoosePhoto={function () { return pushStep('PHOTO_CAPTURE'); }} onChooseVoice={function () {
                setPurchaseMode('WZ_DELIVERY');
                pushStep('VOICE_SPEAK');
            }}/>)}

      {step === 'PHOTO_CAPTURE' && (<PhotoCaptureStep_1.PhotoCaptureStep title={track === 'PARAGON'
                ? 'Zdjęcie paragonu'
                : docPreviewType === 'FAKTURA'
                    ? 'Zdjęcia faktury'
                    : 'Zdjęcia WZ'} subtitle={track === 'PARAGON'
                ? 'Zrób wyraźne zdjęcie paragonu'
                : 'Kolejne strony dodawaj następnymi zdjęciami'} photoPages={photoPages} isCompressingPhoto={isCompressingPhoto} isParsingAi={isParsingAi} isOnline={isOnline} allowMultiple={track !== 'PARAGON'} accent={track === 'INVOICE' ? 'sky' : track === 'PARAGON' ? 'amber' : 'emerald'} onAddFiles={function (files) {
                return void handleAddPhotoFiles(files, track === 'PARAGON' ? 'RECEIPT' : 'DOCUMENT');
            }} onRemovePage={handleRemovePhotoPage} onSubmitOnline={function () {
                if (track === 'PARAGON')
                    void handleReadReceiptPreview({});
                else
                    void handleReadDocumentPreview(docPreviewType);
            }} onSaveOffline={function () {
                var mode = track === 'PARAGON'
                    ? 'PARAGON_PHOTO'
                    : docPreviewType === 'FAKTURA'
                        ? 'INVOICE_PHOTO'
                        : 'WZ_PHOTO';
                void handleSaveToOfflineQueue(mode);
            }} onSkipPreview={track !== 'PARAGON'
                ? function () {
                    setDocPayloads([]);
                    setActiveDocIdx(0);
                    pushStep('DOC_VOICE_NOTE');
                }
                : undefined}/>)}

      {step === 'DOC_PREVIEW' && docPayloads.length > 0 && (<DocPreviewStep_1.DocPreviewStep docType={docPreviewType} docPayloads={docPayloads} activeDocIdx={activeDocIdx} onSelectDocIdx={setActiveDocIdx} wzRef={wzRef} eventDate={eventDate} recordingContext={recordingContext} recordingSec={recordingSec} accent={docPreviewType === 'FAKTURA' ? 'sky' : 'emerald'} onChangeWzRef={function (val) {
                if (docPayloads.length === 1)
                    setWzRef(val);
                setDocPayloads(function (prev) {
                    return prev.map(function (d, i) {
                        return i === activeDocIdx
                            ? __assign(__assign({}, d), { document: __assign(__assign({}, d.document), { number: val || null }) }) : d;
                    });
                });
            }} onToggleRecordDocNumber={function () {
                return recordingContext === 'DOC_NUMBER_VOICE'
                    ? stopRecording()
                    : void startRecording('DOC_NUMBER_VOICE');
            }} onChangeSeller={function (val) {
                return setDocPayloads(function (prev) {
                    return prev.map(function (d, i) {
                        return i === activeDocIdx
                            ? __assign(__assign({}, d), { document: __assign(__assign({}, d.document), { seller: __assign(__assign({}, d.document.seller), { name: val }) }) }) : d;
                    });
                });
            }} onChangeIssueDate={function (val) {
                return setDocPayloads(function (prev) {
                    return prev.map(function (d, i) {
                        return i === activeDocIdx ? __assign(__assign({}, d), { document: __assign(__assign({}, d.document), { issue_date: val }) }) : d;
                    });
                });
            }} onChangeTotalNet={function (val) {
                return setDocPayloads(function (prev) {
                    return prev.map(function (d, i) {
                        return i === activeDocIdx ? __assign(__assign({}, d), { totals: __assign(__assign({}, d.totals), { total_net: val }) }) : d;
                    });
                });
            }} onChangeItem={function (idx, patch) {
                return setDocPayloads(function (prev) {
                    return prev.map(function (d, i) {
                        return i === activeDocIdx
                            ? __assign(__assign({}, d), { items: d.items.map(function (item, itemIdx) {
                                    return itemIdx === idx ? __assign(__assign({}, item), patch) : item;
                                }) }) : d;
                    });
                });
            }} onNext={function () { return pushStep('DOC_VOICE_NOTE'); }}/>)}

      {step === 'DOC_VOICE_NOTE' && (<VoiceNoteStep_1.VoiceNoteStep driverNoteComment={driverNoteComment} onChangeComment={setDriverNoteComment} availableDocNumbers={docPayloads
                .map(function (d) { var _a; return ((_a = d.document) === null || _a === void 0 ? void 0 : _a.number) || ''; })
                .filter(Boolean)} selectedDocNumber={noteTargetDocNo} onSelectDocNumber={setNoteTargetDocNo} recordingContext={recordingContext} recordingSec={recordingSec} isParsingAi={isParsingAi} submitting={submitting} accent={docPreviewType === 'FAKTURA' ? 'sky' : 'emerald'} onToggleRecord={function () {
                return recordingContext === 'DOC_NOTE_VOICE'
                    ? stopRecording()
                    : void startRecording('DOC_NOTE_VOICE');
            }} onSendWithNote={function () { return void handleConfirmDocumentToBiuro(false); }} onSendWithoutNote={function () { return void handleConfirmDocumentToBiuro(true); }}/>)}

      {step === 'PARAGON_INPUT' && (<ChoiceSteps_1.InputMethodChoiceStep title="Zdjęcie czy głos?" subtitle="Zrób zdjęcie paragonu lub powiedz wydatek" photoLabel="Zdjęcie paragonu" photoDesc="Zrób zdjęcie — AI odczyta kwotę i sklep" voiceLabel="Powiedz wydatek" voiceDesc="Nagraj krótko, co i za ile kupiłeś" accent="amber" onChoosePhoto={function () { return pushStep('PHOTO_CAPTURE'); }} onChooseVoice={function () {
                if (recordingContext === 'PARAGON_VOICE') {
                    stopRecording();
                }
                else {
                    void startRecording('PARAGON_VOICE');
                }
            }} directVoiceRecording recordingContext={recordingContext} recordingSec={recordingSec} isParsingAi={isParsingAi} isOnline={isOnline} hasRecordedParagonVoice={Boolean(receiptVoiceBlob)} onSaveParagonVoiceOffline={function () { return void handleSaveToOfflineQueue('PARAGON_VOICE'); }}/>)}

      {step === 'PARAGON_PREVIEW' && receiptPreview && (<ParagonSteps_1.ParagonPreviewStep receiptPreview={receiptPreview} driverNoteComment={driverNoteComment} onChangeAmount={function (val) {
                return setReceiptPreview(function (prev) { return (prev ? __assign(__assign({}, prev), { amount_gross: val }) : prev); });
            }} onChangeVendor={function (val) {
                return setReceiptPreview(function (prev) { return (prev ? __assign(__assign({}, prev), { vendor_name: val }) : prev); });
            }} onChangeDescription={function (val) {
                return setReceiptPreview(function (prev) { return (prev ? __assign(__assign({}, prev), { description: val }) : prev); });
            }} onChangeComment={setDriverNoteComment} onNext={function () { return pushStep('PARAGON_CATEGORY'); }}/>)}

      {step === 'PARAGON_CATEGORY' && receiptPreview && (<ParagonSteps_1.ParagonCategoryStep selectedCategory={receiptPreview.category} submitting={submitting} onSelectCategory={function (cat) {
                return setReceiptPreview(function (prev) { return (prev ? __assign(__assign({}, prev), { category: cat }) : prev); });
            }} onSubmit={function () { return void handleConfirmReceipt(); }}/>)}

      {step === 'VOICE_SPEAK' && (<VoiceFlowSteps_1.VoiceSpeakStep recordingContext={recordingContext} recordingSec={recordingSec} isParsingAi={isParsingAi} isOnline={isOnline} hasAudioBlob={Boolean(audioBlob)} onStartRecord={function () { return void startRecording('START'); }} onStopRecord={stopRecording} onSaveOffline={function () {
                return void handleSaveToOfflineQueue(purchaseMode === 'WZ_DELIVERY' ? 'WZ_VOICE' : 'KSEF_VOICE');
            }} onFillManually={function () {
                setForcedQuestion(null);
                var missing = getNextMissingVoiceQuestion();
                pushStep(missing ? 'VOICE_QUESTION' : 'VOICE_SUMMARY');
            }}/>)}

      {step === 'VOICE_QUESTION' && (<VoiceFlowSteps_1.VoiceQuestionStep missingKind={activeMissingKind} recognizedSite={isSiteCertain && !isSiteAmbiguous ? displaySiteName : undefined} recognizedVendor={isVendorOk ? vendorHint : undefined} recognizedMode={isModeOk
                ? purchaseMode === 'DIRECT_KSEF'
                    ? 'Faktura KSeF'
                    : wzRef
                        ? "WZ: ".concat(wzRef)
                        : 'Na WZ'
                : undefined} recognizedItems={parsedItems.length > 0
                ? parsedItems.map(function (i) { return (i.quantity ? "".concat(i.quantity, "x ").concat(i.name) : i.name); }).join(', ')
                : undefined} sites={sites} siteCandidates={siteCandidates} siteSearch={siteSearch} onSiteSearchChange={setSiteSearch} onSelectSite={function (s) {
                setSelectedSiteId(s.id);
                setSiteHint(s.name);
                setSiteCandidates([]);
                advanceAfterVoiceAnswer({ siteCertain: true, siteAmbiguous: false });
            }} vendorTiles={vendorTiles} vendorHint={vendorHint} customVendorMode={customVendorMode} onSelectVendorTile={function (tile) {
                setVendorHint(tile.vendor_hint);
                setVendorNipHint(tile.vendor_nip_hint);
                setCustomVendorMode(false);
                advanceAfterVoiceAnswer({ vendorOk: true });
            }} onEnableCustomVendor={function () {
                setCustomVendorMode(true);
                setVendorNipHint(null);
            }} onChangeVendorHint={setVendorHint} onConfirmCustomVendor={function () {
                if (vendorHint.trim()) {
                    advanceAfterVoiceAnswer({ vendorOk: true });
                }
            }} onSelectMode={function (m) {
                setPurchaseMode(m);
                if (m === 'DIRECT_KSEF')
                    setWzRef('');
                advanceAfterVoiceAnswer({ modeOk: true, modeVal: m });
            }} wzRef={wzRef} onChangeWzRef={setWzRef} recordingContext={recordingContext} recordingSec={recordingSec} onToggleRecordWzRef={function () {
                return recordingContext === 'WZ_REF' ? stopRecording() : void startRecording('WZ_REF');
            }} onFinishWzRef={function () {
                if (!wzRef.trim())
                    setWzRefSkipped(true);
                advanceAfterVoiceAnswer({ wzRefVal: wzRef, wzSkippedVal: !wzRef.trim() });
            }}/>)}

      {step === 'VOICE_SUMMARY' && (<VoiceFlowSteps_1.VoiceSummaryStep rawText={rawText} onChangeRawText={setRawText} siteName={displaySiteName} isSiteCertain={isSiteCertain && !isSiteAmbiguous} vendorHint={vendorHint} isVendorOk={isVendorOk} purchaseMode={purchaseMode} wzRef={wzRef} isModeOk={isModeOk} parsedItems={parsedItems} manualItemInput={manualItemInput} onChangeManualItemInput={setManualItemInput} onAddManualItem={handleAddManualItem} onRemoveParsedItem={function (idx) { return setParsedItems(function (prev) { return prev.filter(function (_, i) { return i !== idx; }); }); }} onEditField={function (field) {
                setForcedQuestion(field);
                setStep('VOICE_QUESTION');
            }} recordingContext={recordingContext} recordingSec={recordingSec} isParsingAi={isParsingAi} submitting={submitting} onToggleFollowupRecord={function () {
                return recordingContext === 'FOLLOWUP'
                    ? stopRecording()
                    : void startRecording('FOLLOWUP');
            }} onSubmit={function () { return void handleSubmitVoiceNote(); }}/>)}

      {step === 'DONE' && submittedSummary && (<DoneStep_1.DoneStep summary={submittedSummary} onNewReport={resetAll}/>)}
    </WizardShell_1.WizardShell>);
}
