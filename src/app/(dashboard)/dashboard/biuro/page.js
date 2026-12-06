// src/app/(dashboard)/dashboard/biuro/page.tsx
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
exports.default = BiuroPage;
var react_1 = require("react");
var firestore_1 = require("firebase/firestore");
var config_1 = require("@/lib/firebase/config");
var AgentObservabilityConsole_1 = require("@/components/biuro/AgentObservabilityConsole");
var BiuroSettingsPanel_1 = require("@/components/biuro/BiuroSettingsPanel");
var BiuroLogsPanel_1 = require("@/components/biuro/BiuroLogsPanel");
var BiuroVendorRulesPanel_1 = require("@/components/biuro/BiuroVendorRulesPanel");
var BiuroWzModal_1 = require("@/components/biuro/BiuroWzModal");
var BiuroInvoiceModal_1 = require("@/components/biuro/BiuroInvoiceModal");
var BiuroOriginalViewer_1 = require("@/components/biuro/BiuroOriginalViewer");
var BiuroSitesTreePanel_1 = require("@/components/biuro/BiuroSitesTreePanel");
var InvoiceReconciliationCard_1 = require("@/components/biuro/InvoiceReconciliationCard");
var BiuroInvoicesPanel_1 = require("@/components/biuro/BiuroInvoicesPanel");
var polish_erp_sanitizer_1 = require("@/lib/pdf/polish-erp-sanitizer");
var document_labels_1 = require("@/lib/biuro/document-labels");
var wz_search_1 = require("@/lib/biuro/wz-search");
function BiuroPage() {
    var _this = this;
    var _a, _b;
    var _c = (0, react_1.useState)('sites_tree'), activeTab = _c[0], setActiveTab = _c[1];
    // Stan przetwarzania dokumentu w Ingestion Gateway A2A
    var _d = (0, react_1.useState)(false), isProcessing = _d[0], setIsProcessing = _d[1];
    var _e = (0, react_1.useState)(null), uploadError = _e[0], setUploadError = _e[1];
    var _f = (0, react_1.useState)(null), multiDocBanner = _f[0], setMultiDocBanner = _f[1];
    var _g = (0, react_1.useState)(null), currentPayload = _g[0], setCurrentPayload = _g[1];
    var _h = (0, react_1.useState)(null), currentReconciled = _h[0], setCurrentReconciled = _h[1];
    var _j = (0, react_1.useState)(null), currentInvoiceReconciliation = _j[0], setCurrentInvoiceReconciliation = _j[1];
    var _k = (0, react_1.useState)(null), a2aMeta = _k[0], setA2aMeta = _k[1];
    var _l = (0, react_1.useState)(null), selectedFileName = _l[0], setSelectedFileName = _l[1];
    // Modal wklejania JSON
    var _m = (0, react_1.useState)(false), isPasteModalOpen = _m[0], setIsPasteModalOpen = _m[1];
    var _o = (0, react_1.useState)(''), pastedJsonText = _o[0], setPastedJsonText = _o[1];
    // Rzeczywiste dane z Firestore (bez sztucznych baz)
    var _p = (0, react_1.useState)([]), savedDeliveries = _p[0], setSavedDeliveries = _p[1];
    var _q = (0, react_1.useState)([]), savedInvoices = _q[0], setSavedInvoices = _q[1];
    var _r = (0, react_1.useState)([]), siteExpenses = _r[0], setSiteExpenses = _r[1];
    var _s = (0, react_1.useState)([]), ingestHistory = _s[0], setIngestHistory = _s[1];
    var _t = (0, react_1.useState)(''), historySearch = _t[0], setHistorySearch = _t[1];
    var _u = (0, react_1.useState)(false), showHistory = _u[0], setShowHistory = _u[1];
    var _v = (0, react_1.useState)(false), isDragging = _v[0], setIsDragging = _v[1];
    var _w = (0, react_1.useState)([]), batchQueue = _w[0], setBatchQueue = _w[1];
    var _x = (0, react_1.useState)(null), pendingDupPrompt = _x[0], setPendingDupPrompt = _x[1];
    var _y = (0, react_1.useState)('ALL'), wzCategoryFilter = _y[0], setWzCategoryFilter = _y[1];
    var _z = (0, react_1.useState)('ALL'), wzModeToggle = _z[0], setWzModeToggle = _z[1];
    var _0 = (0, react_1.useState)(''), wzVendorFilter = _0[0], setWzVendorFilter = _0[1];
    var _1 = (0, react_1.useState)(''), wzSiteFilter = _1[0], setWzSiteFilter = _1[1];
    var _2 = (0, react_1.useState)('ALL'), wzStatusFilter = _2[0], setWzStatusFilter = _2[1];
    var _3 = (0, react_1.useState)(''), wzSearch = _3[0], setWzSearch = _3[1];
    var _4 = (0, react_1.useState)('DATE_DESC'), wzSortBy = _4[0], setWzSortBy = _4[1];
    var _5 = (0, react_1.useState)({}), semanticWzMatches = _5[0], setSemanticWzMatches = _5[1];
    var _6 = (0, react_1.useState)(false), isSemanticSearching = _6[0], setIsSemanticSearching = _6[1];
    var _7 = (0, react_1.useState)(null), editingWzSiteId = _7[0], setEditingWzSiteId = _7[1];
    var _8 = (0, react_1.useState)(false), isAdvMenuOpen = _8[0], setIsAdvMenuOpen = _8[1];
    var _9 = (0, react_1.useState)(null), modalWzId = _9[0], setModalWzId = _9[1];
    var _10 = (0, react_1.useState)(null), modalInvoiceKey = _10[0], setModalInvoiceKey = _10[1];
    var _11 = (0, react_1.useState)(null), modalReturnWzId = _11[0], setModalReturnWzId = _11[1];
    var _12 = (0, react_1.useState)(null), modalReturnInvoiceKey = _12[0], setModalReturnInvoiceKey = _12[1];
    var _13 = (0, react_1.useState)([]), sites = _13[0], setSites = _13[1];
    var _14 = (0, react_1.useState)([]), vendors = _14[0], setVendors = _14[1];
    var _15 = (0, react_1.useState)([]), vendorRules = _15[0], setVendorRules = _15[1];
    var _16 = (0, react_1.useState)(''), selectedVendorNip = _16[0], setSelectedVendorNip = _16[1];
    // Formularz dodawania nowej reguły dialektu
    var _17 = (0, react_1.useState)(''), newVendorNip = _17[0], setNewVendorNip = _17[1];
    var _18 = (0, react_1.useState)(''), newVendorName = _18[0], setNewVendorName = _18[1];
    var _19 = (0, react_1.useState)(''), newRawName = _19[0], setNewRawName = _19[1];
    var _20 = (0, react_1.useState)(''), newCanonicalName = _20[0], setNewCanonicalName = _20[1];
    var _21 = (0, react_1.useState)(1), newMultiplier = _21[0], setNewMultiplier = _21[1];
    var _22 = (0, react_1.useState)('m2'), newUnit = _22[0], setNewUnit = _22[1];
    var _23 = (0, react_1.useState)(null), originalViewer = _23[0], setOriginalViewer = _23[1];
    var fileInputRef = (0, react_1.useRef)(null);
    // Pobranie zapisanych WZ, bazy dostawców i listy budów z Firestore
    var loadAppData = function () { return __awaiter(_this, void 0, void 0, function () {
        var resDeliveries, txtD, jsonD, _a, resInv, txtInv, jsonInv, _b, resExp, txtExp, jsonExp, _c, resHist, txtHist, jsonHist, _d, resVendors, txtV, jsonV, _e, q, sitesSnap, loadedSites, err_1;
        var _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-deliveries')];
                case 1:
                    resDeliveries = _g.sent();
                    return [4 /*yield*/, resDeliveries.text()];
                case 2:
                    txtD = _g.sent();
                    if (txtD.startsWith('{')) {
                        jsonD = JSON.parse(txtD);
                        if (jsonD.success && Array.isArray(jsonD.data)) {
                            setSavedDeliveries(jsonD.data);
                        }
                    }
                    return [3 /*break*/, 4];
                case 3:
                    _a = _g.sent();
                    setSavedDeliveries([]);
                    return [3 /*break*/, 4];
                case 4:
                    _g.trys.push([4, 7, , 8]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-invoices')];
                case 5:
                    resInv = _g.sent();
                    return [4 /*yield*/, resInv.text()];
                case 6:
                    txtInv = _g.sent();
                    if (txtInv.startsWith('{')) {
                        jsonInv = JSON.parse(txtInv);
                        if (jsonInv.success && Array.isArray(jsonInv.data)) {
                            setSavedInvoices(jsonInv.data);
                        }
                    }
                    return [3 /*break*/, 8];
                case 7:
                    _b = _g.sent();
                    setSavedInvoices([]);
                    return [3 /*break*/, 8];
                case 8:
                    _g.trys.push([8, 11, , 12]);
                    return [4 /*yield*/, fetch('/api/site-expenses')];
                case 9:
                    resExp = _g.sent();
                    return [4 /*yield*/, resExp.text()];
                case 10:
                    txtExp = _g.sent();
                    if (txtExp.startsWith('{')) {
                        jsonExp = JSON.parse(txtExp);
                        if (jsonExp.success && Array.isArray(jsonExp.data)) {
                            setSiteExpenses(jsonExp.data);
                        }
                    }
                    return [3 /*break*/, 12];
                case 11:
                    _c = _g.sent();
                    setSiteExpenses([]);
                    return [3 /*break*/, 12];
                case 12:
                    _g.trys.push([12, 15, , 16]);
                    return [4 /*yield*/, fetch('/api/biuro/ingest-history')];
                case 13:
                    resHist = _g.sent();
                    return [4 /*yield*/, resHist.text()];
                case 14:
                    txtHist = _g.sent();
                    if (txtHist.startsWith('{')) {
                        jsonHist = JSON.parse(txtHist);
                        if (jsonHist.success && Array.isArray(jsonHist.data)) {
                            setIngestHistory(jsonHist.data);
                        }
                    }
                    return [3 /*break*/, 16];
                case 15:
                    _d = _g.sent();
                    setIngestHistory([]);
                    return [3 /*break*/, 16];
                case 16:
                    _g.trys.push([16, 19, , 20]);
                    return [4 /*yield*/, fetch('/api/biuro/vendor-catalog')];
                case 17:
                    resVendors = _g.sent();
                    return [4 /*yield*/, resVendors.text()];
                case 18:
                    txtV = _g.sent();
                    if (txtV.startsWith('{')) {
                        jsonV = JSON.parse(txtV);
                        if (jsonV.success) {
                            setVendors(jsonV.vendors || []);
                            setVendorRules(jsonV.data || []);
                            if (!selectedVendorNip && ((_f = jsonV.vendors) === null || _f === void 0 ? void 0 : _f.length) > 0) {
                                setSelectedVendorNip(jsonV.vendors[0].nip);
                            }
                        }
                    }
                    return [3 /*break*/, 20];
                case 19:
                    _e = _g.sent();
                    setVendors([]);
                    setVendorRules([]);
                    return [3 /*break*/, 20];
                case 20:
                    _g.trys.push([20, 22, , 23]);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, 'sites'), (0, firestore_1.orderBy)('name', 'asc'));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 21:
                    sitesSnap = _g.sent();
                    loadedSites = sitesSnap.docs.map(function (d) { return ({
                        id: d.id,
                        name: d.data().name || d.id,
                        location: d.data().location,
                        status: d.data().status,
                    }); });
                    setSites(loadedSites);
                    return [3 /*break*/, 23];
                case 22:
                    err_1 = _g.sent();
                    console.warn('Nie udało się pobrać listy budów:', err_1);
                    return [3 /*break*/, 23];
                case 23: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        loadAppData();
    }, []);
    var runSemanticWzSearch = function (queryText) { return __awaiter(_this, void 0, void 0, function () {
        var q, res, json, nextMap, _i, _a, m, _b;
        var _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    q = queryText.trim();
                    if (q.length < 2) {
                        setSemanticWzMatches({});
                        return [2 /*return*/];
                    }
                    setIsSemanticSearching(true);
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/wz-semantic-search', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                mode: 'GENERAL',
                                query: q,
                                vendorNip: wzVendorFilter
                                    ? (_c = savedDeliveries.find(function (d) { return d.parties.vendor.name === wzVendorFilter; })) === null || _c === void 0 ? void 0 : _c.parties.vendor.nip
                                    : undefined,
                                limit: 40,
                            }),
                        })];
                case 2:
                    res = _d.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _d.sent();
                    if (json.success && Array.isArray(json.matches)) {
                        nextMap = {};
                        for (_i = 0, _a = json.matches; _i < _a.length; _i++) {
                            m = _a[_i];
                            nextMap[m.id] = { score: m.score, matchedItemName: m.matchedItemName };
                        }
                        setSemanticWzMatches(nextMap);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    _b = _d.sent();
                    return [3 /*break*/, 6];
                case 5:
                    setIsSemanticSearching(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        var q = wzSearch.trim();
        if (activeTab !== 'saved_wz' || q.length < 3) {
            setSemanticWzMatches({});
            return;
        }
        var localHasMatch = savedDeliveries.some(function (del) { return (0, wz_search_1.doesWzMatchLocalQuery)(del, q); });
        if (localHasMatch) {
            setSemanticWzMatches({});
            return;
        }
        var timer = setTimeout(function () {
            void runSemanticWzSearch(q);
        }, 350);
        return function () { return clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wzSearch, activeTab, savedDeliveries]);
    // Przetwarzanie pliku z pełną automatyczną orkiestracją A2A
    var processFileOrBlob = function (fileBlob_1, fileName_1) {
        var args_1 = [];
        for (var _i = 2; _i < arguments.length; _i++) {
            args_1[_i - 2] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([fileBlob_1, fileName_1], args_1, true), void 0, function (fileBlob, fileName, force) {
            var controller, timeoutId, formData, res, responseText, json, payload, err_2;
            var _a, _b, _c, _d;
            if (force === void 0) { force = false; }
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        setIsProcessing(true);
                        setUploadError(null);
                        setMultiDocBanner(null);
                        setSelectedFileName(fileName);
                        setCurrentPayload(null);
                        setCurrentReconciled(null);
                        setCurrentInvoiceReconciliation(null);
                        setA2aMeta(null);
                        controller = new AbortController();
                        timeoutId = setTimeout(function () { return controller.abort(); }, 180000);
                        _e.label = 1;
                    case 1:
                        _e.trys.push([1, 7, 8, 9]);
                        formData = new FormData();
                        formData.append('file', fileBlob, fileName);
                        if (force)
                            formData.append('force', 'true');
                        return [4 /*yield*/, fetch('/api/biuro/process-document', {
                                method: 'POST',
                                body: formData,
                                signal: controller.signal,
                            })];
                    case 2:
                        res = _e.sent();
                        return [4 /*yield*/, res.text()];
                    case 3:
                        responseText = _e.sent();
                        json = null;
                        try {
                            json = JSON.parse(responseText);
                        }
                        catch (_f) {
                            throw new Error("Serwer zwr\u00F3ci\u0142 nieoczekiwan\u0105 odpowied\u017A: ".concat(responseText.slice(0, 120), "..."));
                        }
                        if (!res.ok || !json.success) {
                            throw new Error(json.error || json.details || 'Błąd podczas przetwarzania dokumentu przez agentów A2A.');
                        }
                        if (!json.duplicate) return [3 /*break*/, 5];
                        setUploadError(json.message || "Plik \"".concat(fileName, "\" by\u0142 ju\u017C wcze\u015Bniej przetworzony."));
                        return [4 /*yield*/, loadAppData()];
                    case 4:
                        _e.sent();
                        return [2 /*return*/];
                    case 5:
                        payload = json.data;
                        if ((_b = (_a = payload.document) === null || _a === void 0 ? void 0 : _a.seller) === null || _b === void 0 ? void 0 : _b.name) {
                            payload.document.seller.name = (0, polish_erp_sanitizer_1.sanitizePolishErpArtifacts)(payload.document.seller.name);
                        }
                        if ((_d = (_c = payload.document) === null || _c === void 0 ? void 0 : _c.buyer) === null || _d === void 0 ? void 0 : _d.name) {
                            payload.document.buyer.name = (0, polish_erp_sanitizer_1.sanitizePolishErpArtifacts)(payload.document.buyer.name);
                        }
                        payload.items = (payload.items || []).map(function (it) { return (__assign(__assign({}, it), { raw_name: (0, polish_erp_sanitizer_1.sanitizePolishErpArtifacts)(it.raw_name) })); });
                        setCurrentPayload(payload);
                        setCurrentReconciled(json.reconciled_delivery || null);
                        setCurrentInvoiceReconciliation(json.invoice_reconciliation || null);
                        setA2aMeta(json.a2a_meta);
                        if (json.multi_document && json.processed_count > 1) {
                            setUploadError(null);
                            setMultiDocBanner({
                                count: json.processed_count,
                                numbers: Array.isArray(json.extracted_numbers) ? json.extracted_numbers : [],
                            });
                        }
                        // Odśwież dane z Firestore (zapisane WZ oraz nowo nauczone reguły dostawców)
                        return [4 /*yield*/, loadAppData()];
                    case 6:
                        // Odśwież dane z Firestore (zapisane WZ oraz nowo nauczone reguły dostawców)
                        _e.sent();
                        return [3 /*break*/, 9];
                    case 7:
                        err_2 = _e.sent();
                        if ((err_2 === null || err_2 === void 0 ? void 0 : err_2.name) === 'AbortError') {
                            setUploadError('Przekroczono czas oczekiwania (180s) na odpowiedź serwera A2A. Sprawdź szczegóły w zakładce „Logi A2A”.');
                        }
                        else {
                            setUploadError(err_2.message || 'Wystąpił błąd podczas analizy pliku.');
                        }
                        return [3 /*break*/, 9];
                    case 8:
                        clearTimeout(timeoutId);
                        setIsProcessing(false);
                        return [7 /*endfinally*/];
                    case 9: return [2 /*return*/];
                }
            });
        });
    };
    // Masowy import wielu plików (20-30 WZ / Faktur naraz) z kontrolowaną współbieżnością
    var runBatchUpload = function (files_1) {
        var args_1 = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args_1[_i - 1] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([files_1], args_1, true), void 0, function (files, force) {
            var initialQueue, CONCURRENCY, cursor, worker;
            var _this = this;
            if (force === void 0) { force = false; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (files.length === 0)
                            return [2 /*return*/];
                        setPendingDupPrompt(null);
                        setUploadError(null);
                        setMultiDocBanner(null);
                        if (!(files.length === 1)) return [3 /*break*/, 2];
                        setBatchQueue([]);
                        return [4 /*yield*/, processFileOrBlob(files[0], files[0].name, force)];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                    case 2:
                        setCurrentPayload(null);
                        setCurrentReconciled(null);
                        setCurrentInvoiceReconciliation(null);
                        setA2aMeta(null);
                        initialQueue = files.map(function (f, idx) { return ({
                            id: "".concat(Date.now(), "-").concat(idx, "-").concat(f.name),
                            fileName: f.name,
                            fileSize: f.size,
                            status: 'PENDING',
                        }); });
                        setBatchQueue(initialQueue);
                        setIsProcessing(true);
                        CONCURRENCY = 2;
                        cursor = 0;
                        worker = function () { return __awaiter(_this, void 0, void 0, function () {
                            var _loop_1;
                            var _a, _b, _c, _d;
                            return __generator(this, function (_e) {
                                switch (_e.label) {
                                    case 0:
                                        _loop_1 = function () {
                                            var idx, file, itemId, formData, res, json_1, payload_1, docCategory_1, err_3;
                                            return __generator(this, function (_f) {
                                                switch (_f.label) {
                                                    case 0:
                                                        idx = cursor++;
                                                        file = files[idx];
                                                        itemId = initialQueue[idx].id;
                                                        setBatchQueue(function (prev) {
                                                            return prev.map(function (it) { return (it.id === itemId ? __assign(__assign({}, it), { status: 'PROCESSING' }) : it); });
                                                        });
                                                        _f.label = 1;
                                                    case 1:
                                                        _f.trys.push([1, 4, , 5]);
                                                        formData = new FormData();
                                                        formData.append('file', file, file.name);
                                                        if (force)
                                                            formData.append('force', 'true');
                                                        return [4 /*yield*/, fetch('/api/biuro/process-document', {
                                                                method: 'POST',
                                                                body: formData,
                                                            })];
                                                    case 2:
                                                        res = _f.sent();
                                                        return [4 /*yield*/, res.json()];
                                                    case 3:
                                                        json_1 = _f.sent();
                                                        if (!res.ok || !json_1.success) {
                                                            throw new Error(json_1.error || json_1.details || 'Błąd przetwarzania');
                                                        }
                                                        if (json_1.duplicate) {
                                                            setBatchQueue(function (prev) {
                                                                return prev.map(function (it) {
                                                                    var _a;
                                                                    return it.id === itemId
                                                                        ? __assign(__assign({}, it), { status: 'DUPLICATE', docNumber: ((_a = json_1.existing) === null || _a === void 0 ? void 0 : _a.document_number) || undefined, message: json_1.message || 'Duplikat — pominięto' }) : it;
                                                                });
                                                            });
                                                        }
                                                        else {
                                                            payload_1 = json_1.data;
                                                            docCategory_1 = ((_a = json_1.invoice_reconciliation) === null || _a === void 0 ? void 0 : _a.invoice_category) ||
                                                                ((_c = (_b = json_1.reconciled_delivery) === null || _b === void 0 ? void 0 : _b.metadata) === null || _c === void 0 ? void 0 : _c.document_category) ||
                                                                ((_d = payload_1.document) === null || _d === void 0 ? void 0 : _d.invoice_category) ||
                                                                'MATERIAL_PURCHASE';
                                                            setBatchQueue(function (prev) {
                                                                return prev.map(function (it) {
                                                                    var _a, _b;
                                                                    return it.id === itemId
                                                                        ? __assign(__assign({}, it), { status: 'DONE', docType: ((_a = payload_1.document) === null || _a === void 0 ? void 0 : _a.type) || 'DOKUMENT', docNumber: json_1.multi_document && json_1.processed_count > 1
                                                                                ? "".concat(json_1.processed_count, " dok. (").concat((json_1.extracted_numbers || []).slice(0, 2).join(', '), "...)")
                                                                                : ((_b = payload_1.document) === null || _b === void 0 ? void 0 : _b.number) || undefined, docCategory: docCategory_1 }) : it;
                                                                });
                                                            });
                                                        }
                                                        return [3 /*break*/, 5];
                                                    case 4:
                                                        err_3 = _f.sent();
                                                        setBatchQueue(function (prev) {
                                                            return prev.map(function (it) {
                                                                return it.id === itemId
                                                                    ? __assign(__assign({}, it), { status: 'ERROR', message: (err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd sieci' }) : it;
                                                            });
                                                        });
                                                        return [3 /*break*/, 5];
                                                    case 5: return [2 /*return*/];
                                                }
                                            });
                                        };
                                        _e.label = 1;
                                    case 1:
                                        if (!(cursor < files.length)) return [3 /*break*/, 3];
                                        return [5 /*yield**/, _loop_1()];
                                    case 2:
                                        _e.sent();
                                        return [3 /*break*/, 1];
                                    case 3: return [2 /*return*/];
                                }
                            });
                        }); };
                        return [4 /*yield*/, Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, function () { return worker(); }))];
                    case 3:
                        _a.sent();
                        setIsProcessing(false);
                        return [4 /*yield*/, loadAppData()];
                    case 4:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    var handleIncomingFiles = function (fileList) { return __awaiter(_this, void 0, void 0, function () {
        var files, knownNames, duplicateNames;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    files = Array.from(fileList || []);
                    if (files.length === 0)
                        return [2 /*return*/];
                    knownNames = new Set(ingestHistory.map(function (h) { return h.file_name; }));
                    duplicateNames = files.filter(function (f) { return knownNames.has(f.name); }).map(function (f) { return f.name; });
                    if (duplicateNames.length > 0) {
                        setPendingDupPrompt({ files: files, duplicateNames: duplicateNames });
                        return [2 /*return*/];
                    }
                    return [4 /*yield*/, runBatchUpload(files, false)];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    var handleFileUpload = function (e) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(e.target.files && e.target.files.length > 0)) return [3 /*break*/, 2];
                    return [4 /*yield*/, handleIncomingFiles(e.target.files)];
                case 1:
                    _a.sent();
                    _a.label = 2;
                case 2:
                    if (fileInputRef.current)
                        fileInputRef.current.value = '';
                    return [2 /*return*/];
            }
        });
    }); };
    var handlePasteSubmit = function () { return __awaiter(_this, void 0, void 0, function () {
        var blob;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!pastedJsonText.trim())
                        return [2 /*return*/];
                    setIsPasteModalOpen(false);
                    blob = new Blob([pastedJsonText.trim()], { type: 'application/json' });
                    return [4 /*yield*/, processFileOrBlob(blob, 'wklejony_dokument_ksef.json')];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    // Usunięcie WZ z Firestore
    var handleDeleteWz = function (reconciliationId, e) { return __awaiter(_this, void 0, void 0, function () {
        var res, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (e)
                        e.stopPropagation();
                    if (!confirm("Czy na pewno chcesz trwale usun\u0105\u0107 dokument WZ (".concat(reconciliationId, ")?")))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetch("/api/biuro/reconciled-deliveries?id=".concat(encodeURIComponent(reconciliationId)), {
                            method: 'DELETE',
                        })];
                case 2:
                    res = _a.sent();
                    if (res.ok) {
                        setSavedDeliveries(function (prev) { return prev.filter(function (d) { return d.reconciliation_id !== reconciliationId; }); });
                        if (modalWzId === reconciliationId)
                            setModalWzId(null);
                    }
                    return [3 /*break*/, 4];
                case 3:
                    err_4 = _a.sent();
                    console.error('Błąd podczas usuwania WZ:', err_4);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Szybkie zatwierdzenie WZ w tabeli / modalu
    var handleApproveWzQuick = function (reconciliationId, e) { return __awaiter(_this, void 0, void 0, function () {
        var res, err_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (e)
                        e.stopPropagation();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, , 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-deliveries', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ reconciliation_id: reconciliationId, approve_hitl: true }),
                        })];
                case 2:
                    res = _a.sent();
                    if (!res.ok) return [3 /*break*/, 4];
                    return [4 /*yield*/, loadAppData()];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [3 /*break*/, 6];
                case 5:
                    err_5 = _a.sent();
                    console.error('Błąd podczas zatwierdzania WZ:', err_5);
                    return [3 /*break*/, 6];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Zmiana przypisanej budowy dla WZ
    var handleChangeWzSite = function (reconciliationId, siteId, e) { return __awaiter(_this, void 0, void 0, function () {
        var chosenSite, targetSiteName, res, err_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (e)
                        e.stopPropagation();
                    chosenSite = sites.find(function (s) { return s.id === siteId; });
                    targetSiteName = chosenSite ? chosenSite.name : 'Nie przypisano';
                    // Optymistyczna aktualizacja UI
                    setSavedDeliveries(function (prev) { return prev.map(function (d) {
                        if (d.reconciliation_id === reconciliationId) {
                            return __assign(__assign({}, d), { parties: __assign(__assign({}, d.parties), { target_site_id: siteId || null, target_site: targetSiteName }) });
                        }
                        return d;
                    }); });
                    setEditingWzSiteId(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, , 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-deliveries', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                reconciliation_id: reconciliationId,
                                target_site_id: siteId || null,
                                target_site: targetSiteName,
                                reconcile_vendor_invoices: true,
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    if (!res.ok) return [3 /*break*/, 4];
                    return [4 /*yield*/, loadAppData()];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [3 /*break*/, 6];
                case 5:
                    err_6 = _a.sent();
                    console.error('Błąd aktualizacji budowy:', err_6);
                    return [3 /*break*/, 6];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Dodanie nowej reguły dialektu
    var handleAddVendorRule = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var targetNip, newRule, err_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    targetNip = (newVendorNip || selectedVendorNip).replace(/\D/g, '');
                    if (!targetNip || !newRawName || !newCanonicalName)
                        return [2 /*return*/];
                    newRule = {
                        vendor_nip: targetNip,
                        vendor_raw_name: newRawName,
                        clean_lookup_key: newRawName.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
                        vendor_invoiced_unit: 'szt',
                        canonical_product_id: "MAT-CUSTOM-".concat(Date.now()),
                        canonical_name: newCanonicalName,
                        pesam_accounting_unit: newUnit,
                        conversion_rule: {
                            multiplier: Number(newMultiplier) || 1,
                            formula: "1 szt = ".concat(newMultiplier, " ").concat(newUnit),
                            operation: 'MULTIPLY'
                        },
                        confidence_score: 1.0,
                        learned_source: 'HUMAN_VERIFIED',
                        usage_count: 1,
                        last_used_at: new Date().toISOString()
                    };
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, fetch('/api/biuro/vendor-catalog', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(__assign(__assign({}, newRule), { vendorName: newVendorName || undefined }))
                        })];
                case 2:
                    _a.sent();
                    setNewRawName('');
                    setNewCanonicalName('');
                    setNewVendorNip('');
                    setNewVendorName('');
                    return [4 /*yield*/, loadAppData()];
                case 3:
                    _a.sent();
                    setSelectedVendorNip(targetNip);
                    return [3 /*break*/, 5];
                case 4:
                    err_7 = _a.sent();
                    console.error('Błąd zapisu reguły:', err_7);
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    // Usunięcie reguły dialektu z Firestore
    var handleDeleteVendorRule = function (nip, cleanLookupKey) { return __awaiter(_this, void 0, void 0, function () {
        var res, err_8;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("Czy na pewno chcesz usun\u0105\u0107 regu\u0142\u0119 \"".concat(cleanLookupKey, "\" dla NIP ").concat(nip, "?")))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, , 6]);
                    return [4 /*yield*/, fetch("/api/biuro/vendor-catalog?nip=".concat(encodeURIComponent(nip), "&key=").concat(encodeURIComponent(cleanLookupKey)), {
                            method: 'DELETE',
                        })];
                case 2:
                    res = _a.sent();
                    if (!res.ok) return [3 /*break*/, 4];
                    return [4 /*yield*/, loadAppData()];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [3 /*break*/, 6];
                case 5:
                    err_8 = _a.sent();
                    console.error('Błąd usuwania reguły:', err_8);
                    return [3 /*break*/, 6];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var unassignedWzCount = savedDeliveries.filter(function (d) { var _a; return !((_a = d.parties) === null || _a === void 0 ? void 0 : _a.target_site_id); }).length;
    var isAdvancedTabActive = activeTab === 'vendors' ||
        activeTab === 'materials_catalog' ||
        activeTab === 'settings' ||
        activeTab === 'vendor_rules' ||
        activeTab === 'logs_arch';
    var modalWz = modalWzId
        ? savedDeliveries.find(function (d) { return d.reconciliation_id === modalWzId; }) || null
        : null;
    var modalInvoice = modalInvoiceKey
        ? savedInvoices.find(function (inv) { return (inv.id || inv.invoice_number) === modalInvoiceKey || inv.invoice_number === modalInvoiceKey; }) || null
        : null;
    return (<div className="space-y-6 pb-12 font-sans max-w-7xl mx-auto">
      {/* ── NAGŁÓWEK MODUŁU BIURO (BEZ DUPLIKACJI SIDEBARA/HEADERA) ── */}
      <div className="space-y-1">
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Obieg dokumentów i rozliczenia budów
        </h1>
        <p className="text-xs text-slate-500">
          Wgrywaj dokumenty, przypisuj WZ do budów, rozliczaj faktury oraz przeglądaj powiązania na projektach.
        </p>
      </div>

      {/* ── PASEK ZAKŁADEK POD LINIĄ + MENU ZAAWANSOWANE ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1 -mb-px">
          <button type="button" onClick={function () { setActiveTab('ingest_lab'); setIsAdvMenuOpen(false); }} className={"px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ".concat(activeTab === 'ingest_lab'
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}>
            <span>↑</span>
            <span>Wgraj dokumenty</span>
          </button>

          <button type="button" onClick={function () { setActiveTab('saved_wz'); setIsAdvMenuOpen(false); }} className={"px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ".concat(activeTab === 'saved_wz'
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}>
            <span>Dokumenty WZ</span>
            <span className="font-mono text-[11px] text-slate-500">{savedDeliveries.length}</span>
            {unassignedWzCount > 0 && (<span className="font-mono text-[11px] font-bold text-amber-600">
                · {unassignedWzCount} do wyboru
              </span>)}
          </button>

          <button type="button" onClick={function () { setActiveTab('invoices'); setIsAdvMenuOpen(false); }} className={"px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ".concat(activeTab === 'invoices'
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}>
            <span>Faktury</span>
            <span className="font-mono text-[11px] text-slate-500">{savedInvoices.length}</span>
          </button>

          <button type="button" onClick={function () { setActiveTab('sites_tree'); setIsAdvMenuOpen(false); }} className={"px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ".concat(activeTab === 'sites_tree'
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}>
            <span>Budowy i dopasowania</span>
          </button>

          <button type="button" onClick={function () { setActiveTab('expenses'); setIsAdvMenuOpen(false); }} className={"px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ".concat(activeTab === 'expenses'
            ? 'border-blue-600 text-blue-700'
            : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300')}>
            <span>Paragony i Naprawy</span>
            <span className="font-mono text-[11px] text-slate-500">{siteExpenses.length}</span>
            {siteExpenses.filter(function (e) { return e.approval_status === 'PENDING_CONSERVATOR'; }).length > 0 && (<span className="font-mono text-[11px] font-bold text-amber-600">
                · {siteExpenses.filter(function (e) { return e.approval_status === 'PENDING_CONSERVATOR'; }).length} do akceptacji
              </span>)}
          </button>
        </div>

        {/* Menu rozwijane Zaawansowane */}
        <div className="relative pb-2">
          <button type="button" onClick={function () { return setIsAdvMenuOpen(function (v) { return !v; }); }} className={"px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ".concat(isAdvancedTabActive
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50')}>
            <span>Zaawansowane</span>
            <span className="text-[10px]">{isAdvMenuOpen ? '▴' : '▾'}</span>
          </button>

          {isAdvMenuOpen && (<div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40">
              {[
                { id: 'vendors', label: "Baza dostawc\u00F3w i aliasy (".concat(vendors.length, ")") },
                { id: 'materials_catalog', label: 'Reguły normalizacji jednostek' },
                { id: 'settings', label: 'Ustawienia i progi decyzyjne' },
                { id: 'vendor_rules', label: 'Reguły dostawców (AI)' },
                { id: 'logs_arch', label: 'Logi i architektura systemu' },
            ].map(function (item) { return (<button key={item.id} type="button" onClick={function () {
                    setActiveTab(item.id);
                    setIsAdvMenuOpen(false);
                }} className={"w-full text-left px-4 py-2 text-xs font-semibold transition cursor-pointer ".concat(activeTab === item.id
                    ? 'bg-blue-50 text-blue-700 font-bold'
                    : 'text-slate-700 hover:bg-slate-50')}>
                  {item.label}
                </button>); })}
            </div>)}
        </div>
      </div>

      {/* ── WIDOK 1: INGESTIA & AGENT OBSERVABILITY ── */}
      {activeTab === 'ingest_lab' && (<div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Wprowadź dokument WZ lub fakturę (Automatyczny Potok 8 Agentów)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upuść plik PDF, skan z telefonu lub XML/JSON KSeF. System automatycznie rozpozna pozycje, dopasuje budowę z Twojej listy, przeliczy jednostki i zapisze WZ w bazie.
              </p>
            </div>

            <div onDragOver={function (e) {
                e.preventDefault();
                setIsDragging(true);
            }} onDragLeave={function () { return setIsDragging(false); }} onDrop={function (e) { return __awaiter(_this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            e.preventDefault();
                            setIsDragging(false);
                            if (!(e.dataTransfer.files && e.dataTransfer.files.length > 0)) return [3 /*break*/, 2];
                            return [4 /*yield*/, handleIncomingFiles(e.dataTransfer.files)];
                        case 1:
                            _a.sent();
                            _a.label = 2;
                        case 2: return [2 /*return*/];
                    }
                });
            }); }} className={"border-2 border-dashed rounded-2xl p-6 transition text-center space-y-4 ".concat(isDragging
                ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
                : 'border-blue-200 hover:border-blue-400 bg-blue-50/20')}>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.xml,.json,.mp3,.m4a,.wav" onChange={handleFileUpload} className="hidden" id="biuro-file-input"/>

              <div className="space-y-1">
                <span className="text-3xl block">📤</span>
                <h3 className="font-extrabold text-slate-800 text-sm">
                  Przeciągnij pliki WZ lub faktury tutaj (nawet 20–30 naraz) albo wybierz z dysku
                </h3>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  PDF cyfrowy (Fast-Path), skan z kabiny (Vision), XML KSeF lub notatka audio kierowcy. System automatycznie pilnuje duplikatów.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <label htmlFor="biuro-file-input" className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow cursor-pointer transition flex items-center gap-1.5 active:scale-95">
                  <span>📁</span>
                  <span>Wybierz pliki z dysku</span>
                </label>

                <button type="button" onClick={function () { return setIsPasteModalOpen(true); }} className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl shadow cursor-pointer transition flex items-center gap-1.5 active:scale-95 border border-slate-700">
                  <span>📋</span>
                  <span>Wklej JSON</span>
                </button>

                <button type="button" onClick={function () { return setShowHistory(function (v) { return !v; }); }} className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-sm cursor-pointer transition flex items-center gap-1.5 border border-slate-300">
                  <span>🗂️</span>
                  <span>Historia plików ({ingestHistory.length})</span>
                </button>
              </div>

              {pendingDupPrompt && (<div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl max-w-2xl mx-auto text-left space-y-3">
                  <div className="text-xs font-extrabold text-amber-950 flex items-center gap-2">
                    <span>⚠️</span>
                    <span>Wykryto pliki o nazwach już obecnych w historii ({pendingDupPrompt.duplicateNames.length} z {pendingDupPrompt.files.length}):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pendingDupPrompt.duplicateNames.slice(0, 8).map(function (name) { return (<span key={name} className="px-2 py-0.5 bg-white border border-amber-200 rounded font-mono text-[11px] text-amber-900">
                        {name}
                      </span>); })}
                    {pendingDupPrompt.duplicateNames.length > 8 && (<span className="text-[11px] text-amber-800 font-semibold">
                        +{pendingDupPrompt.duplicateNames.length - 8} kolejnych...
                      </span>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button type="button" onClick={function () {
                    var dupSet = new Set(pendingDupPrompt.duplicateNames);
                    var onlyNew = pendingDupPrompt.files.filter(function (f) { return !dupSet.has(f.name); });
                    if (onlyNew.length === 0) {
                        setPendingDupPrompt(null);
                        setUploadError('Wszystkie wybrane pliki zostały już wcześniej przetworzone.');
                        return;
                    }
                    runBatchUpload(onlyNew, false);
                }} className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition">
                      ✅ Pomiń duplikaty i wgraj tylko nowe ({pendingDupPrompt.files.length - pendingDupPrompt.duplicateNames.length})
                    </button>
                    <button type="button" onClick={function () { return runBatchUpload(pendingDupPrompt.files, true); }} className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl cursor-pointer transition">
                      🔄 Przetwórz wszystkie mimo to
                    </button>
                    <button type="button" onClick={function () { return setPendingDupPrompt(null); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl cursor-pointer transition">
                      Anuluj
                    </button>
                  </div>
                </div>)}

              {uploadError && (<div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl max-w-lg mx-auto">
                  ⚠️ {uploadError}
                </div>)}

              {multiDocBanner && (<div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs rounded-2xl max-w-2xl mx-auto text-left space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold flex items-center gap-2">
                      <span>📚</span>
                      <span>Rozpoznano i zapisano {multiDocBanner.count} dokumentów z jednego pliku PDF</span>
                    </span>
                    <button type="button" onClick={function () { return setMultiDocBanner(null); }} className="px-2 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold cursor-pointer">
                      ✕
                    </button>
                  </div>
                  {multiDocBanner.numbers.length > 0 && (<div className="flex flex-wrap gap-1.5">
                      {multiDocBanner.numbers.map(function (num, idx) { return (<span key={"".concat(num, "-").concat(idx)} className="px-2 py-0.5 bg-white border border-emerald-200 rounded font-mono text-[11px] font-bold text-emerald-900">
                          {num}
                        </span>); })}
                    </div>)}
                </div>)}

              {isProcessing && batchQueue.length === 0 && (<div className="p-4 bg-white border border-blue-200 rounded-2xl max-w-lg mx-auto shadow-sm space-y-2 animate-pulse text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-blue-700">
                    <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"/>
                    <span>Automatyczna orkiestracja 8 agentów A2A w toku...</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Plik: <b className="text-slate-800 font-mono">{selectedFileName}</b>
                  </p>
                </div>)}

              {batchQueue.length > 0 && (function () {
                var doneCount = batchQueue.filter(function (i) { return i.status === 'DONE' || i.status === 'DUPLICATE' || i.status === 'ERROR'; }).length;
                var okCount = batchQueue.filter(function (i) { return i.status === 'DONE'; }).length;
                var dupCount = batchQueue.filter(function (i) { return i.status === 'DUPLICATE'; }).length;
                var errCount = batchQueue.filter(function (i) { return i.status === 'ERROR'; }).length;
                var pct = Math.round((doneCount / batchQueue.length) * 100);
                return (<div className="p-4 bg-white border border-slate-200 rounded-2xl max-w-3xl mx-auto text-left space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-900">
                        📦 Masowy import dokumentów: {doneCount} / {batchQueue.length} ({pct}%)
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">✅ Zapisano: {okCount}</span>
                        {dupCount > 0 && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">⚠️ Duplikaty: {dupCount}</span>}
                        {errCount > 0 && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">❌ Błędy: {errCount}</span>}
                        {!isProcessing && (<button type="button" onClick={function () { return setBatchQueue([]); }} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer">
                            ✕ Zamknij
                          </button>)}
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: "".concat(pct, "%") }}/>
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {batchQueue.map(function (item) {
                        var nature = (0, document_labels_1.getDocumentNatureMeta)(item.docCategory);
                        return (<div key={item.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono truncate font-semibold text-slate-800">{item.fileName}</span>
                              {item.docType && (<span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                                  {item.docType} {item.docNumber ? "\u2022 ".concat(item.docNumber) : ''}
                                </span>)}
                              {item.status === 'DONE' && (<span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(nature.badgeClass)}>
                                  {nature.shortLabel}
                                </span>)}
                            </div>
                            <div className="shrink-0 font-bold text-[11px]">
                              {item.status === 'PENDING' && <span className="text-slate-400">⏳ W kolejce</span>}
                              {item.status === 'PROCESSING' && <span className="text-blue-600">⚙️ Przetwarzanie...</span>}
                              {item.status === 'DONE' && <span className="text-emerald-700">✅ Zapisano</span>}
                              {item.status === 'DUPLICATE' && <span className="text-amber-700">⚠️ Duplikat</span>}
                              {item.status === 'ERROR' && <span className="text-rose-600" title={item.message}>❌ {item.message || 'Błąd'}</span>}
                            </div>
                          </div>);
                    })}
                    </div>
                  </div>);
            })()}
            </div>

            {showHistory && (<div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-800">
                    🗂️ Historia przetworzonych plików (`biuro_ingest_history`)
                  </div>
                  <input type="text" value={historySearch} onChange={function (e) { return setHistorySearch(e.target.value); }} placeholder="Szukaj nazwy pliku lub numeru..." className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs w-full sm:w-64"/>
                </div>
                {ingestHistory.length === 0 ? (<p className="text-xs text-slate-500 italic">Brak zapisanych plików w historii.</p>) : (<div className="max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {ingestHistory
                        .filter(function (h) {
                        var q = historySearch.trim().toLowerCase();
                        if (!q)
                            return true;
                        return (h.file_name.toLowerCase().includes(q) ||
                            (h.document_number || '').toLowerCase().includes(q) ||
                            (h.document_numbers || []).some(function (n) { return n.toLowerCase().includes(q); }) ||
                            (h.vendor_name || '').toLowerCase().includes(q));
                    })
                        .map(function (h) {
                        var _a;
                        var nature = (0, document_labels_1.getDocumentNatureMeta)(h.document_category);
                        return (<div key={h.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-slate-800 truncate max-w-[240px]">{h.file_name}</span>
                              {h.document_type && (<span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                                  {h.document_type}
                                </span>)}
                              {(((_a = h.document_numbers) === null || _a === void 0 ? void 0 : _a.length) || h.document_number) && (<span className="font-mono text-[11px] text-blue-700 font-bold">
                                  {h.document_numbers && h.document_numbers.length > 1
                                    ? h.document_numbers.join(', ')
                                    : h.document_number}
                                </span>)}
                              <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold ".concat(nature.badgeClass)}>
                                {nature.shortLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-mono">
                                {h.processed_at ? new Date(h.processed_at).toLocaleString('pl-PL') : ''}
                              </span>
                              <button type="button" title="Usuń z historii (pozwoli ponownie wgrać ten plik)" onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0: return [4 /*yield*/, fetch("/api/biuro/ingest-history?id=".concat(encodeURIComponent(h.id)), { method: 'DELETE' })];
                                        case 1:
                                            _a.sent();
                                            return [4 /*yield*/, loadAppData()];
                                        case 2:
                                            _a.sent();
                                            return [2 /*return*/];
                                    }
                                });
                            }); }} className="px-2 py-0.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white rounded text-[10px] font-bold cursor-pointer transition">
                                🗑️
                              </button>
                            </div>
                          </div>);
                    })}
                  </div>)}
              </div>)}
          </div>

          {currentInvoiceReconciliation && (<InvoiceReconciliationCard_1.default result={currentInvoiceReconciliation} sites={sites}/>)}

          {currentPayload && !currentInvoiceReconciliation && (<AgentObservabilityConsole_1.default key={currentPayload.meta.ingest_id} payload={currentPayload} reconciledDelivery={currentReconciled} a2aMeta={a2aMeta} onApproved={function () {
                    loadAppData();
                    setTimeout(function () {
                        setCurrentPayload(null);
                        setCurrentReconciled(null);
                        setA2aMeta(null);
                    }, 1500);
                }}/>)}
        </div>)}

      {/* ── WIDOK 2: DOKUMENTY WZ (CZYSTA TABELA + MODAL PODGLĄDU) ── */}
      {activeTab === 'saved_wz' && (function () {
            var uniqueVendors = Array.from(new Set(savedDeliveries.map(function (d) { return d.parties.vendor.name; }).filter(Boolean)));
            var filteredWzs = savedDeliveries
                .filter(function (del) {
                var _a, _b, _c, _d, _e, _f, _g;
                if (wzModeToggle === 'NEEDS_SITE' && ((_a = del.parties) === null || _a === void 0 ? void 0 : _a.target_site_id))
                    return false;
                if (wzCategoryFilter === 'SUBCONTRACTOR_SERVICE' && ((_b = del.metadata) === null || _b === void 0 ? void 0 : _b.document_category) !== 'SUBCONTRACTOR_SERVICE')
                    return false;
                if (wzCategoryFilter === 'MATERIAL_PURCHASE' && ((_c = del.metadata) === null || _c === void 0 ? void 0 : _c.document_category) === 'SUBCONTRACTOR_SERVICE')
                    return false;
                if (wzVendorFilter && del.parties.vendor.name !== wzVendorFilter)
                    return false;
                if (wzSiteFilter === 'UNASSIGNED' && ((_d = del.parties) === null || _d === void 0 ? void 0 : _d.target_site_id))
                    return false;
                if (wzSiteFilter && wzSiteFilter !== 'UNASSIGNED' && ((_e = del.parties) === null || _e === void 0 ? void 0 : _e.target_site_id) !== wzSiteFilter)
                    return false;
                var hasInv = Boolean(del.financial_summary.ksef_matched_invoice_no) ||
                    (((_f = del.financial_summary.ksef_matched_invoice_nos) === null || _f === void 0 ? void 0 : _f.length) || 0) > 0;
                var isSigned = Boolean((_g = del.manager_signature) === null || _g === void 0 ? void 0 : _g.is_signed);
                if (wzStatusFilter === 'WAITING_FV' && hasInv)
                    return false;
                if (wzStatusFilter === 'MATCHED_FV' && !hasInv)
                    return false;
                if (wzStatusFilter === 'WAITING_MGR' && isSigned)
                    return false;
                if (wzStatusFilter === 'SIGNED_MGR' && !isSigned)
                    return false;
                if (wzSearch.trim()) {
                    var localMatch = (0, wz_search_1.doesWzMatchLocalQuery)(del, wzSearch);
                    var semanticHit = semanticWzMatches[del.reconciliation_id];
                    if (!localMatch && !semanticHit)
                        return false;
                }
                return true;
            })
                .sort(function (a, b) {
                if (wzSortBy === 'NET_DESC')
                    return (b.financial_summary.total_net_wz || 0) - (a.financial_summary.total_net_wz || 0);
                if (wzSortBy === 'NET_ASC')
                    return (a.financial_summary.total_net_wz || 0) - (b.financial_summary.total_net_wz || 0);
                var da = a.metadata.document_date || a.metadata.created_at || '';
                var dbDate = b.metadata.document_date || b.metadata.created_at || '';
                return dbDate.localeCompare(da);
            });
            var clearWzFilters = function () {
                setWzModeToggle('ALL');
                setWzCategoryFilter('ALL');
                setWzVendorFilter('');
                setWzSiteFilter('');
                setWzStatusFilter('ALL');
                setWzSearch('');
                setWzSortBy('DATE_DESC');
            };
            return (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Pasek górny z przełącznikiem 2-opcjowym i filtrami */}
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
                  <button type="button" onClick={function () { return setWzModeToggle('ALL'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(wzModeToggle === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}>
                    Wszystkie WZ ({savedDeliveries.length})
                  </button>
                  <button type="button" onClick={function () { return setWzModeToggle('NEEDS_SITE'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ".concat(wzModeToggle === 'NEEDS_SITE' ? 'bg-white text-amber-800 shadow-xs' : 'text-amber-700 hover:text-amber-900')}>
                    Do wyboru budowy ({unassignedWzCount})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input type="text" value={wzSearch} onChange={function (e) { return setWzSearch(e.target.value); }} placeholder="Szukaj nr WZ, dostawcy, towaru (Tor 1/2)..." className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-64 outline-none focus:ring-2 focus:ring-blue-500"/>
                  {wzSearch.trim().length >= 2 && (<button type="button" disabled={isSemanticSearching} onClick={function () { return void runSemanticWzSearch(wzSearch); }} className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50" title="Wymuś wyszukiwanie semantyczne AI po wektorach nazw materiałów">
                      {isSemanticSearching ? '⏳ AI...' : '🧠 Szukaj AI'}
                    </button>)}
                  <button type="button" onClick={clearWzFilters} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition">
                    Wyczyść filtry
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <select value={wzVendorFilter} onChange={function (e) { return setWzVendorFilter(e.target.value); }} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option value="">Wszyscy dostawcy</option>
                  {uniqueVendors.map(function (v) { return <option key={v} value={v}>{v}</option>; })}
                </select>

                <select value={wzSiteFilter} onChange={function (e) { return setWzSiteFilter(e.target.value); }} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option value="">Wszystkie budowy</option>
                  <option value="UNASSIGNED">Wymagają wskazania budowy</option>
                  {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                </select>

                <select value={wzStatusFilter} onChange={function (e) { return setWzStatusFilter(e.target.value); }} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option value="ALL">Wszystkie statusy</option>
                  <option value="WAITING_FV">Oczekują na fakturę</option>
                  <option value="MATCHED_FV">Rozliczone z fakturą</option>
                  <option value="WAITING_MGR">Czekają na potwierdzenie kierownika</option>
                  <option value="SIGNED_MGR">Potwierdzone przez kierownika</option>
                </select>

                <select value={wzCategoryFilter} onChange={function (e) { return setWzCategoryFilter(e.target.value); }} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option value="ALL">Typ: Wszystkie</option>
                  <option value="MATERIAL_PURCHASE">Typ: Materiałowe</option>
                  <option value="SUBCONTRACTOR_SERVICE">Typ: Usługowe</option>
                </select>

                <select value={wzSortBy} onChange={function (e) { return setWzSortBy(e.target.value); }} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option value="DATE_DESC">Sortuj: Najnowsze</option>
                  <option value="NET_DESC">Sortuj: Kwota malejąco</option>
                  <option value="NET_ASC">Sortuj: Kwota rosnąco</option>
                </select>
              </div>
            </div>

            {filteredWzs.length === 0 ? (<div className="p-10 text-center text-xs text-slate-500 space-y-1">
                <div className="font-bold text-slate-700 text-sm">Brak dokumentów WZ spełniających kryteria</div>
                <p>Zmień filtry lub wgraj nowy plik WZ w zakładce „Wgraj dokumenty”.</p>
              </div>) : (<div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                      <th className="p-3.5">Numer WZ i rozliczenie</th>
                      <th className="p-3.5">Dostawca</th>
                      <th className="p-3.5">Budowa (PESAM)</th>
                      <th className="p-3.5">Nagranie kierowcy</th>
                      <th className="p-3.5 text-right">Netto / Brutto</th>
                      <th className="p-3.5 text-right">Akcje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWzs.map(function (del) {
                        var _a, _b, _c, _d, _e, _f;
                        var hasSite = Boolean((_a = del.parties) === null || _a === void 0 ? void 0 : _a.target_site_id);
                        var hasAudio = Boolean(((_b = del.driver_audit) === null || _b === void 0 ? void 0 : _b.is_physically_confirmed) || ((_c = del.driver_audit) === null || _c === void 0 ? void 0 : _c.driver_audio_text));
                        var isSigned = Boolean((_d = del.manager_signature) === null || _d === void 0 ? void 0 : _d.is_signed);
                        var invNos = del.financial_summary.ksef_matched_invoice_nos &&
                            del.financial_summary.ksef_matched_invoice_nos.length > 0
                            ? del.financial_summary.ksef_matched_invoice_nos
                            : del.financial_summary.ksef_matched_invoice_no
                                ? [del.financial_summary.ksef_matched_invoice_no]
                                : [];
                        var isEditingSite = editingWzSiteId === del.reconciliation_id;
                        return (<tr key={del.reconciliation_id} onClick={function () { return setModalWzId(del.reconciliation_id); }} className="hover:bg-slate-50/80 cursor-pointer transition align-top">
                          {/* 1. Numer WZ i rozliczenie */}
                          <td className="p-3.5 space-y-1">
                            <div className="font-mono font-black text-blue-700 hover:underline">
                              {del.metadata.source_wz_id}
                            </div>
                            {semanticWzMatches[del.reconciliation_id] && (<div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-700">
                                🧠 AI {semanticWzMatches[del.reconciliation_id].score}%
                                {semanticWzMatches[del.reconciliation_id].matchedItemName
                                    ? " \u00B7 ".concat(semanticWzMatches[del.reconciliation_id].matchedItemName)
                                    : ''}
                              </div>)}
                            <div className="text-[11px] font-semibold">
                              {invNos.length > 0 ? (!hasSite ? (<span className="text-amber-700">
                                    Podpięta pod {invNos[0]} (brak budowy)
                                  </span>) : (<button type="button" onClick={function (e) {
                                    e.stopPropagation();
                                    setModalReturnWzId(del.reconciliation_id);
                                    setModalInvoiceKey(invNos[0]);
                                }} className="text-emerald-700 hover:underline cursor-pointer">
                                    {del.financial_summary.billing_status === 'PARTIALLY_BILLED'
                                    ? "Cz\u0119\u015Bciowo na FV: ".concat(invNos.join(', '))
                                    : "Rozliczona: ".concat(invNos.join(', '))}
                                  </button>)) : (<span className="text-blue-700">Oczekuje na fakturę</span>)}
                            </div>
                            <div className="text-[11px]">
                              {isSigned ? (<span className="text-emerald-700 font-semibold">✓ Potwierdził kierownik</span>) : (<span className="text-slate-400">Czeka na kierownika budowy</span>)}
                            </div>
                            {(function () {
                                var linkedExp = siteExpenses.find(function (e) {
                                    return e.linked_doc_id === del.reconciliation_id ||
                                        (e.linked_doc_no &&
                                            del.metadata.source_wz_id &&
                                            e.linked_doc_no.toUpperCase() ===
                                                del.metadata.source_wz_id.toUpperCase());
                                });
                                if (!linkedExp)
                                    return null;
                                var st = linkedExp.approval_status || 'APPROVED';
                                return (<div className="pt-0.5">
                                  <span className={"inline-block rounded-full px-2 py-0.5 text-[10px] font-bold border ".concat(st === 'PENDING_CONSERVATOR'
                                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                                        : st === 'REJECTED'
                                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                                            : 'bg-emerald-50 text-emerald-700 border-emerald-300')}>
                                    {st === 'PENDING_CONSERVATOR'
                                        ? '🔧 Do akceptacji konserwatora'
                                        : st === 'REJECTED'
                                            ? '🔧 Konserwator: Odrzucono'
                                            : '🔧 Konserwator: Zaakceptowano'}
                                  </span>
                                </div>);
                            })()}
                          </td>

                          {/* 2. Dostawca */}
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900 max-w-[210px] truncate">
                              {del.parties.vendor.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {((_e = del.items) === null || _e === void 0 ? void 0 : _e.length) || 0} poz.
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              NIP: {del.parties.vendor.nip || 'brak'}
                            </div>
                          </td>

                          {/* 3. Budowa (PESAM) */}
                          <td className="p-3.5" onClick={function (e) { return e.stopPropagation(); }}>
                            {hasSite && !isEditingSite ? (<div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">{del.parties.target_site}</span>
                                  {(function () {
                                    var cm = (0, document_labels_1.getSiteConfidenceMeta)(del.parties.site_match_confidence, del.parties.site_match_method, del.parties.site_resolution_source);
                                    return cm ? (<span title={cm.tooltip} className={"px-1.5 py-0.5 rounded-full text-[10px] font-bold border ".concat(cm.badgeClass)}>
                                        {cm.label}
                                      </span>) : null;
                                })()}
                                  <button type="button" onClick={function () { return setEditingWzSiteId(del.reconciliation_id); }} className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer">
                                    Zmień
                                  </button>
                                </div>
                                {del.parties.site_resolution_source === 'DRIVER_VOICE_ANCHOR' && (<div className="text-[10px] font-semibold text-blue-700">
                                    Przypisano z nagrania kierowcy
                                  </div>)}
                                {del.parties.site_resolution_source === 'INVOICE_SETTLED' && (<div className="text-[10px] font-semibold text-sky-700">
                                    Przypisano z rozliczonej faktury
                                  </div>)}
                                {del.parties.raw_site_hint && del.parties.raw_site_hint !== del.parties.target_site && (<div className="text-[10px] text-slate-400">
                                    Na WZ: {del.parties.raw_site_hint}
                                  </div>)}
                              </div>) : (<div className={"p-2 rounded-xl border space-y-1.5 ".concat(hasSite ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-200')}>
                                {!hasSite && (<div className="text-[10px] font-semibold text-amber-900">
                                    Na WZ: {del.parties.raw_site_hint || del.parties.target_site || 'brak dopisku'}
                                  </div>)}
                                <select value={del.parties.target_site_id || ''} onChange={function (e) { return handleChangeWzSite(del.reconciliation_id, e.target.value, e); }} className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 max-w-[200px] cursor-pointer">
                                  <option value="">
                                    {del.parties.target_site ? "-- Wybierz (".concat(del.parties.raw_site_hint || del.parties.target_site, ") --") : '-- Wybierz budowę --'}
                                  </option>
                                  {del.parties.site_candidates && del.parties.site_candidates.length > 0 && (<optgroup label="Pasujące z dokumentu">
                                      {del.parties.site_candidates.map(function (cand) { return (<option key={"cand-".concat(cand.id)} value={cand.id}>
                                          ⭐ {cand.name} {cand.location ? "(".concat(cand.location, ")") : ''}
                                        </option>); })}
                                    </optgroup>)}
                                  <optgroup label="Wszystkie budowy PESAM">
                                    {sites.map(function (site) { return (<option key={site.id} value={site.id}>
                                        {site.name} {site.location ? "(".concat(site.location, ")") : ''}
                                      </option>); })}
                                  </optgroup>
                                </select>
                              </div>)}
                          </td>

                          {/* 4. Nagranie kierowcy */}
                          <td className="p-3.5 text-[11px]">
                            {hasAudio ? (<span className="text-emerald-700 font-semibold">✓ Powiązano</span>) : (<span className="text-slate-400">Brak nagrania</span>)}
                          </td>

                          {/* 5. Netto / Brutto */}
                          <td className="p-3.5 text-right font-mono">
                            <div className="font-bold text-slate-900">{del.financial_summary.total_net_wz.toFixed(2)} zł</div>
                            <div className="text-[10px] text-slate-500">{del.financial_summary.total_gross_wz.toFixed(2)} zł br.</div>
                          </td>

                          {/* 6. Akcje */}
                          <td className="p-3.5 text-right" onClick={function (e) { return e.stopPropagation(); }}>
                            <div className="inline-flex items-center gap-1.5">
                              {((_f = del.metadata.source_file) === null || _f === void 0 ? void 0 : _f.storage_path) && !del.metadata.source_file.deleted_at && (<button type="button" onClick={function (e) {
                                    e.stopPropagation();
                                    setOriginalViewer({
                                        storagePath: del.metadata.source_file.storage_path,
                                        fileName: del.metadata.source_file.file_name,
                                        mimeType: del.metadata.source_file.mime_type,
                                        title: "WZ ".concat(del.metadata.source_wz_id),
                                    });
                                }} className="px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg text-[11px] font-bold text-blue-700 cursor-pointer transition" title="Podgląd oryginalnego pliku">
                                  👁️ Oryginał
                                </button>)}
                              <button type="button" onClick={function () { return setModalWzId(del.reconciliation_id); }} className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition">
                                Otwórz WZ
                              </button>
                            </div>
                          </td>
                        </tr>);
                    })}
                  </tbody>
                </table>
              </div>)}
          </div>);
        })()}

      {/* ── WIDOK 3: FAKTURY ── */}
      {activeTab === 'invoices' && (<BiuroInvoicesPanel_1.default invoices={savedInvoices} sites={sites} onRefresh={loadAppData} onOpenOriginal={function (target) { return setOriginalViewer(target); }} onGoToUpload={function () {
                setActiveTab('ingest_lab');
                setIsAdvMenuOpen(false);
            }} onOpenInvoice={function (inv) {
                setModalReturnWzId(null);
                setModalInvoiceKey(inv.id || inv.invoice_number);
            }}/>)}

      {/* ── WIDOK 4: BUDOWY I DOPASOWANIA ── */}
      {activeTab === 'sites_tree' && (<BiuroSitesTreePanel_1.default sites={sites} deliveries={savedDeliveries} invoices={savedInvoices} siteExpenses={siteExpenses} onOpenWz={function (del) { return setModalWzId(del.reconciliation_id); }} onOpenInvoice={function (inv) {
                setModalReturnWzId(null);
                setModalInvoiceKey(inv.id || inv.invoice_number);
            }} onOpenOriginal={function (target) { return setOriginalViewer(target); }}/>)}

      {/* ── WIDOK 4B: PARAGONY I NAPRAWY (PODGLĄD KSIĘGOWEJ BEZ AKCEPTACJI) ── */}
      {activeTab === 'expenses' && (<div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Paragony i koszty napraw zgłoszone przez kierowców
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Podgląd dla księgowości z przekształconymi notatkami głosowymi. Akceptacją zarządza Konserwator lub audytor w Rozliczeniach Projektów.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
              Łącznie: {siteExpenses.length} poz.
            </span>
          </div>

          {siteExpenses.length === 0 ? (<div className="bg-white p-10 rounded-2xl border border-dashed border-slate-300 text-center text-sm text-slate-500">
              Brak paragonów i zgłoszonych kosztów napraw.
            </div>) : (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-black">
                    <tr>
                      <th className="p-3.5">Data / Budowa</th>
                      <th className="p-3.5">Pozycja / Sklep</th>
                      <th className="p-3.5">Przekształcona notatka głosowa kierowcy</th>
                      <th className="p-3.5">Źródło</th>
                      <th className="p-3.5 text-right">Kwota</th>
                      <th className="p-3.5">Status Konserwatora</th>
                      <th className="p-3.5 text-right">Akcje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {siteExpenses.map(function (exp) {
                    var _a;
                    var st = exp.approval_status || 'APPROVED';
                    return (<tr key={exp.id} className="hover:bg-slate-50/70 align-top">
                          <td className="p-3.5 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{exp.siteName || exp.siteId}</div>
                            <div className="text-[11px] text-slate-500">{exp.date}</div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900">{exp.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {exp.vendor_name ? "".concat(exp.vendor_name, " \u2022 ") : ''}
                              {exp.category}
                              {exp.reportedByName ? " \u2022 ".concat(exp.reportedByName) : ''}
                            </div>
                          </td>
                          <td className="p-3.5 max-w-xs">
                            {exp.notes ? (<p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2">
                                💬 {exp.notes}
                              </p>) : (<span className="text-slate-400 italic">Brak dodatkowego opisu</span>)}
                          </td>
                          <td className="p-3.5 whitespace-nowrap space-y-1">
                            <div className="font-mono text-[11px] font-bold text-slate-700">
                              {exp.linked_doc_type || 'PARAGON'}
                              {exp.linked_doc_no ? ": ".concat(exp.linked_doc_no) : ''}
                            </div>
                            {((_a = exp.source_file) === null || _a === void 0 ? void 0 : _a.storage_path) && (<button type="button" onClick={function () {
                                return setOriginalViewer({
                                    title: "".concat(exp.linked_doc_type || 'Paragon', " \u2022 ").concat(exp.title),
                                    storagePath: exp.source_file.storage_path,
                                    mimeType: exp.source_file.mime_type,
                                    fileName: exp.source_file.file_name,
                                });
                            }} className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer">
                                Podgląd oryginału
                              </button>)}
                          </td>
                          <td className="p-3.5 text-right whitespace-nowrap font-mono font-black text-slate-900">
                            {exp.awaiting_amount
                            ? 'Czeka na FV'
                            : "".concat(Number(exp.amount || 0).toFixed(2), " z\u0142")}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span className={"inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black border ".concat(st === 'PENDING_CONSERVATOR'
                            ? 'bg-amber-50 text-amber-800 border-amber-300'
                            : st === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-300')}>
                              {st === 'PENDING_CONSERVATOR'
                            ? '⏳ Do akceptacji'
                            : st === 'REJECTED'
                                ? '❌ Odrzucono'
                                : '✅ Zaakceptowano'}
                            </span>
                          </td>
                          <td className="p-3.5 text-right whitespace-nowrap">
                            <button type="button" onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                            var res, json, err_9;
                            return __generator(this, function (_a) {
                                switch (_a.label) {
                                    case 0:
                                        if (!confirm("Czy na pewno chcesz trwale usun\u0105\u0107 wpis \"".concat(exp.title, "\"?")))
                                            return [2 /*return*/];
                                        _a.label = 1;
                                    case 1:
                                        _a.trys.push([1, 4, , 5]);
                                        return [4 /*yield*/, fetch("/api/site-expenses?id=".concat(encodeURIComponent(exp.id)), {
                                                method: 'DELETE',
                                            })];
                                    case 2:
                                        res = _a.sent();
                                        return [4 /*yield*/, res.json()];
                                    case 3:
                                        json = _a.sent();
                                        if (!res.ok || !json.success) {
                                            throw new Error(json.error || 'Nie udało się usunąć wpisu.');
                                        }
                                        setSiteExpenses(function (prev) { return prev.filter(function (item) { return item.id !== exp.id; }); });
                                        return [3 /*break*/, 5];
                                    case 4:
                                        err_9 = _a.sent();
                                        alert((err_9 === null || err_9 === void 0 ? void 0 : err_9.message) || 'Błąd usuwania wpisu.');
                                        return [3 /*break*/, 5];
                                    case 5: return [2 /*return*/];
                                }
                            });
                        }); }} className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer transition" title="Usuń paragon / wydatek">
                              🗑️ Usuń
                            </button>
                          </td>
                        </tr>);
                })}
                  </tbody>
                </table>
              </div>
            </div>)}
        </div>)}

      {/* ── WIDOK 3: BAZA DOSTAWCÓW & DIALEKTÓW PER NIP (CZYSTA BAZA) ── */}
      {activeTab === 'vendors' && (<div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>🏢</span> Pamięć Dialektów Dostawców (Firestore: vendor_catalogs/&#123;nip&#125;)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lista zawiera wyłącznie rzeczywiste hurtownie i reguły zapisane podczas pracy systemu lub dodane ręcznie. Możesz usunąć dowolną regułę.
                </p>
              </div>

              {/* Dynamiczne przyciski dostawców z Firestore */}
              {vendors.length > 0 && (<div className="flex flex-wrap items-center gap-2">
                  <button onClick={function () { return setSelectedVendorNip(''); }} className={"px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ".concat(selectedVendorNip === '' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700')}>
                    Wszyscy ({vendorRules.length})
                  </button>
                  {vendors.map(function (v) { return (<button key={v.nip} onClick={function () { return setSelectedVendorNip(v.nip); }} className={"px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ".concat(selectedVendorNip === v.nip ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700')}>
                      {v.name ? "".concat(v.name.slice(0, 22), "...") : 'Dostawca'} ({v.nip})
                    </button>); })}
                </div>)}
            </div>

            {vendorRules.length === 0 ? (<div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                <span className="text-3xl block">🗄️</span>
                <div className="font-bold text-slate-700 text-sm">Baza dialektów dostawców jest czysta</div>
                <p className="text-xs text-slate-500">
                  Gdy przeprocesujesz pierwsze WZ lub dodasz regułę poniżej, hurtownia i jej indeksy pojawią się w tym katalogu.
                </p>
              </div>) : (<div className="space-y-4">
                {Object.entries(vendorRules
                    .filter(function (r) { return !selectedVendorNip || r.vendor_nip === selectedVendorNip; })
                    .reduce(function (acc, rule) {
                    var key = rule.vendor_nip || 'NIEZNANY';
                    if (!acc[key])
                        acc[key] = [];
                    acc[key].push(rule);
                    return acc;
                }, {})).map(function (_a) {
                    var nip = _a[0], items = _a[1];
                    var vendorInfo = vendors.find(function (v) { return v.nip === nip; });
                    return (<div key={nip} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span>🏢</span>
                          <span className="font-extrabold text-slate-900 text-xs">
                            {(vendorInfo === null || vendorInfo === void 0 ? void 0 : vendorInfo.name) || 'Hurtownia / Dostawca'}
                          </span>
                          <span className="px-2 py-0.5 bg-white border border-slate-300 rounded font-mono text-[11px] font-bold text-slate-600">
                            NIP: {nip}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-mono text-[11px] font-bold">
                          {items.length} poz.
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                              <th className="p-3">Lokalna Nazwa w Hurtowni</th>
                              <th className="p-3">Jedn. Fakturowa</th>
                              <th className="p-3">Kanon PESAM</th>
                              <th className="p-3">Reguła Przeliczenia</th>
                              <th className="p-3 text-center">Użycia</th>
                              <th className="p-3 text-center">Akcje</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {items.map(function (r, idx) { return (<tr key={"".concat(r.vendor_nip, "-").concat(r.clean_lookup_key, "-").concat(idx)} className="hover:bg-slate-50/80">
                                <td className="p-3 font-semibold text-slate-800">{r.vendor_raw_name}</td>
                                <td className="p-3 font-mono font-bold text-amber-700">{r.vendor_invoiced_unit}</td>
                                <td className="p-3 font-semibold text-emerald-800">
                                  {r.canonical_name} ({r.canonical_product_id})
                                </td>
                                <td className="p-3 font-mono text-blue-700 font-bold">
                                  {r.conversion_rule.formula}
                                </td>
                                <td className="p-3 text-center font-mono font-bold text-slate-800">
                                  {r.usage_count}x
                                </td>
                                <td className="p-3 text-center">
                                  <button type="button" onClick={function () { return handleDeleteVendorRule(r.vendor_nip, r.clean_lookup_key); }} className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition cursor-pointer">
                                    🗑️ Usuń
                                  </button>
                                </td>
                              </tr>); })}
                          </tbody>
                        </table>
                      </div>
                    </div>);
                })}
              </div>)}

            {/* Formularz dodawania nowej reguły */}
            <form onSubmit={handleAddVendorRule} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                Dodaj ręcznie nową regułę dialektu dostawcy
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">NIP Dostawcy:</label>
                  <input type="text" placeholder={selectedVendorNip || 'np. 8722410651'} value={newVendorNip || selectedVendorNip} onChange={function (e) { return setNewVendorNip(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono" required/>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa Dostawcy (opcj.):</label>
                  <input type="text" placeholder="np. CMB Dębica" value={newVendorName} onChange={function (e) { return setNewVendorName(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"/>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa z faktury/WZ:</label>
                  <input type="text" placeholder="np. PROFIL C-50 4MB" value={newRawName} onChange={function (e) { return setNewRawName(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900" required/>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa standardowa PESAM:</label>
                  <input type="text" placeholder="np. Profil C-50 4m" value={newCanonicalName} onChange={function (e) { return setNewCanonicalName(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900" required/>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Mnożnik:</label>
                  <input type="number" step="0.001" value={newMultiplier} onChange={function (e) { return setNewMultiplier(parseFloat(e.target.value) || 1); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900" required/>
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Jedn. PESAM:</label>
                    <select value={newUnit} onChange={function (e) { return setNewUnit(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900">
                      <option value="m2">m2</option>
                      <option value="mb">mb</option>
                      <option value="szt">szt</option>
                      <option value="kg">kg</option>
                      <option value="l">l</option>
                    </select>
                  </div>
                  <button type="submit" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow">
                    Zapisz
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>)}

      {/* ── WIDOK 4: SŁOWNIK TOWARÓW & REGUŁ NORMALIZACJI ── */}
      {activeTab === 'materials_catalog' && (<div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <span>📐</span> Zasady Normalizacji Geometrycznej PESAM
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Wzory fizyczne używane przez Podagenta Odkrywania Geometrii do automatycznego przeliczania jednostek hurtowni na jednostki kosztorysowe budowy.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>📏</span> Profile Stalowe &rarr; mb
                </span>
                <p className="text-slate-600 text-xs">
                  Hurtownie sprzedają profile w sztukach, ale inżynierowie rozliczają podwykonawców w <strong>metrach bieżących (mb)</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: sztuki × długość w metrach
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>📐</span> Płyty OSB / G-K &rarr; m²
                </span>
                <p className="text-slate-600 text-xs">
                  Płyta 1250x2500 mm w hurtowni figuruje jako 1 sztuka. Kosztorys przyjmuje <strong>3.125 m²</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: szerokość (m) × długość (m)
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>🔩</span> Wkręty i Kołki &rarr; szt
                </span>
                <p className="text-slate-600 text-xs">
                  Hurtownia fakturowała w paczkach (np. po 200 szt.). Na budowie ewidencja prowadzona jest w <strong>sztukach</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: opakowania × ilość w paczce
                </div>
              </div>
            </div>
          </div>
        </div>)}

      {/* ── WIDOK 5: USTAWIENIA & REGUŁY DECYZYJNE ── */}
      {activeTab === 'settings' && (<BiuroSettingsPanel_1.default />)}

      {/* ── WIDOK 6 & 7: LOGI I ARCHITEKTURA SYSTEMU A2A ── */}
      {activeTab === 'logs_arch' && (<div className="space-y-6">
          <BiuroLogsPanel_1.default />

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">📐</span>
                <h2 className="text-base font-black text-slate-900">
                  Architektura A2A PESAM: Moduł 1 + Moduł 2
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase">
                  8 Agentów Wykonawczych
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Rozdział semantyki tekstu (modele AI) od ścisłej arytmetyki finansowej (TypeScript + Decimal.js) eliminuje halucynacje i zapewnia 100% zgodności z KSeF.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🧭</span>
                  <span>1. IngestionRouterAgent (Dyspozytor)</span>
                </div>
                <p className="text-slate-600">
                  Deterministyczna analiza nagłówków i struktury binarnej bez użycia LLM (0 zł kosztu, 2-10 ms).
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>⚡</span>
                  <span>2. FastPathWorkerAgent & Gatekeeper</span>
                </div>
                <p className="text-slate-600">
                  Dekompresja FlateDecode z pełną obsługą Windows-1250 i autokorektą polskich znaków.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🗄️</span>
                  <span>3. VendorMemoryAgent (per NIP)</span>
                </div>
                <p className="text-slate-600">
                  Pamięć Firestore mapująca specyficzne nazwy hurtowni na standard PESAM za 0 zł kosztu API.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🎙️</span>
                  <span>4. VoiceAnchorMatcher (SOP 4s)</span>
                </div>
                <p className="text-slate-600">
                  Dwuetapowa weryfikacja meldunku kierowcy z konfigurowalnymi progami tolerancji i dopasowaniem budów.
                </p>
              </div>
            </div>
          </div>
        </div>)}

      {/* ── WIDOK 8: REGUŁY DOSTAWCÓW W JĘZYKU NATURALNYM ── */}
      {activeTab === 'vendor_rules' && (<BiuroVendorRulesPanel_1.default />)}

      {/* ── MODAL PODGLĄDU DOKUMENTU WZ ── */}
      {modalWz && (<BiuroWzModal_1.default delivery={modalWz} sites={sites} backToInvoiceLabel={modalReturnInvoiceKey
                ? ((_a = savedInvoices.find(function (inv) { return inv.id === modalReturnInvoiceKey || inv.invoice_number === modalReturnInvoiceKey; })) === null || _a === void 0 ? void 0 : _a.invoice_number) || modalReturnInvoiceKey
                : null} onBackToInvoice={modalReturnInvoiceKey
                ? function () {
                    var targetInv = modalReturnInvoiceKey;
                    setModalWzId(null);
                    setModalReturnInvoiceKey(null);
                    setModalInvoiceKey(targetInv);
                }
                : undefined} onClose={function () {
                setModalWzId(null);
                setModalReturnInvoiceKey(null);
            }} onChangeSite={function (recId, siteId) { return handleChangeWzSite(recId, siteId); }} onApproveQuick={function (recId) { return handleApproveWzQuick(recId); }} onDelete={function (recId) { return handleDeleteWz(recId); }} onOpenOriginal={function (target) { return setOriginalViewer(target); }} onOpenInvoice={function (invNo, fromWzId) {
                setModalWzId(null);
                setModalReturnInvoiceKey(null);
                setModalReturnWzId(fromWzId);
                setModalInvoiceKey(invNo);
            }}/>)}

      {/* ── MODAL PODGLĄDU FAKTURY ── */}
      {modalInvoice && (<BiuroInvoiceModal_1.default invoice={modalInvoice} sites={sites} onOpenOriginal={function (target) { return setOriginalViewer(target); }} onOpenWz={function (wzRecId) {
                var currentInvKey = modalInvoice.id || modalInvoice.invoice_number;
                setModalInvoiceKey(null);
                setModalReturnWzId(null);
                setModalReturnInvoiceKey(currentInvKey);
                setModalWzId(wzRecId);
            }} backToWzLabel={modalReturnWzId
                ? ((_b = savedDeliveries.find(function (d) { return d.reconciliation_id === modalReturnWzId; })) === null || _b === void 0 ? void 0 : _b.metadata.source_wz_id) || modalReturnWzId
                : null} onBackToWz={modalReturnWzId
                ? function () {
                    var targetWz = modalReturnWzId;
                    setModalInvoiceKey(null);
                    setModalReturnWzId(null);
                    setModalWzId(targetWz);
                }
                : undefined} onClose={function () {
                setModalInvoiceKey(null);
                setModalReturnWzId(null);
            }} onUpdated={loadAppData} onDelete={function (id) { return __awaiter(_this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            if (!confirm('Usunąć tę fakturę z listy rozliczeń?'))
                                return [2 /*return*/];
                            return [4 /*yield*/, fetch("/api/biuro/reconciled-invoices?id=".concat(encodeURIComponent(id)), { method: 'DELETE' })];
                        case 1:
                            _a.sent();
                            setModalInvoiceKey(null);
                            setModalReturnWzId(null);
                            return [4 /*yield*/, loadAppData()];
                        case 2:
                            _a.sent();
                            return [2 /*return*/];
                    }
                });
            }); }}/>)}

      {/* ── NIEZALEŻNY PODGLĄD ORYGINAŁU PDF / SKANU ── */}
      <BiuroOriginalViewer_1.default target={originalViewer} onClose={function () { return setOriginalViewer(null); }}/>

      {/* ── MODAL WKLEJANIA JSON ── */}
      {isPasteModalOpen && (<div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">📋</span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Wklej JSON (Strumień KSeF / Canonical Ingest)
                </h3>
              </div>
              <button onClick={function () { return setIsPasteModalOpen(false); }} className="text-slate-400 hover:text-slate-600 text-lg font-bold">
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Wklej obiekt JSON zwrócony przez API KSeF lub zunifikowany kontrakt dostawy. System natychmiast uruchomi pełny potok 8 agentów.
            </p>

            <textarea value={pastedJsonText} onChange={function (e) { return setPastedJsonText(e.target.value); }} rows={12} placeholder='{\n  "document": {\n    "type": "WZ",\n    ...\n  },\n  "items": [...]\n}' className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"/>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={function () { return setIsPasteModalOpen(false); }} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition">
                Anuluj
              </button>
              <button type="button" onClick={handlePasteSubmit} disabled={!pastedJsonText.trim()} className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition">
                Przetwórz automatycznie &rarr;
              </button>
            </div>
          </div>
        </div>)}
    </div>);
}
