"use strict";
// ============================================================
// PESAM 3.0 – Hook czasu rzeczywistego dla mapy zakresu (ScopeManifest)
// ============================================================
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
exports.useScopeManifest = useScopeManifest;
var react_1 = require("react");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var statusToColor = function (status) {
    switch (status) {
        case 'COVERED': return 'green';
        case 'GAP_FILLED': return 'yellow';
        case 'NEEDS_QUANTITY': return 'blue';
        case 'TECH_REQUIRED': return 'purple';
        case 'MISSING': return 'red';
        case 'NEEDS_REVIEW':
        case 'WAITING_USER':
        default: return 'gray';
    }
};
function useScopeManifest(tenderId) {
    var _this = this;
    var _a = (0, react_1.useState)(null), manifest = _a[0], setManifest = _a[1];
    var _b = (0, react_1.useState)(true), isLoading = _b[0], setIsLoading = _b[1];
    var _c = (0, react_1.useState)(null), error = _c[0], setError = _c[1];
    var _d = (0, react_1.useState)([]), heatMap = _d[0], setHeatMap = _d[1];
    var _e = (0, react_1.useState)([]), pendingQuestions = _e[0], setPendingQuestions = _e[1];
    var _f = (0, react_1.useState)({
        coveragePercent: 0,
        confidenceScore: 0,
        objectType: '',
        covered: 0,
        needsQuantity: 0,
        gapFilled: 0,
        techRequired: 0,
        missing: 0
    }), coverageStats = _f[0], setCoverageStats = _f[1];
    (0, react_1.useEffect)(function () {
        if (!tenderId) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        setError(null);
        // Nasłuchiwanie dokumentu wygenerowanego przez agenta WBS_ARCHITECT
        var unsub = (0, firestore_1.onSnapshot)((0, firestore_1.doc)(config_1.db, "tenders/".concat(tenderId, "/scopeManifest"), 'main'), function (snap) {
            var _a, _b, _c;
            if (snap.exists()) {
                var data_1 = snap.data();
                setManifest(data_1);
                // Budowanie HeatMapy na podstawie CoverageStatus i requiredDivisions
                var entries_1 = [];
                var questions_1 = [];
                var covered_1 = 0, needsQuantity_1 = 0, gapFilled_1 = 0, techRequired_1 = 0, missing_1 = 0;
                // POPRAWKA TS7006: Dodano jawne typy dla parametrów cov, d oraz e
                (_a = data_1.coverageStatus) === null || _a === void 0 ? void 0 : _a.forEach(function (cov) {
                    var _a, _b, _c, _d;
                    var division = (_a = data_1.requiredDivisions) === null || _a === void 0 ? void 0 : _a.find(function (d) { return d.divisionId === cov.divisionId; });
                    var element = (_b = division === null || division === void 0 ? void 0 : division.elements) === null || _b === void 0 ? void 0 : _b.find(function (e) { return e.elementId === cov.elementId; });
                    if (!element)
                        return;
                    var color = statusToColor(cov.status);
                    // Statystyki
                    if (color === 'green')
                        covered_1++;
                    if (color === 'blue')
                        needsQuantity_1++;
                    if (color === 'yellow')
                        gapFilled_1++;
                    if (color === 'purple')
                        techRequired_1++;
                    if (color === 'red')
                        missing_1++;
                    // Pytania od roju
                    if (cov.pendingQuestion) {
                        questions_1.push({
                            elementId: cov.elementId,
                            elementName: element.name,
                            question: cov.pendingQuestion
                        });
                    }
                    // Budowanie dynamicznego opisu (Tooltip)
                    var tooltipText = "".concat(element.name, " \u00B7 Stan: ").concat(cov.status, " (").concat(cov.dataQuality, ")");
                    if (cov.gapFillerNote)
                        tooltipText += " \u00B7 ".concat(cov.gapFillerNote);
                    entries_1.push({
                        elementId: cov.elementId,
                        elementName: element.name,
                        divisionId: cov.divisionId,
                        divisionName: (division === null || division === void 0 ? void 0 : division.divisionName) || '',
                        color: color,
                        isMandatoryByLaw: element.isMandatoryByLaw,
                        quantityEstimated: (_c = cov.quantityEstimated) !== null && _c !== void 0 ? _c : null,
                        gapFillerValue: (_d = cov.gapFillerValue) !== null && _d !== void 0 ? _d : null,
                        tooltipText: tooltipText
                    });
                });
                setHeatMap(entries_1);
                setPendingQuestions(questions_1);
                // Przeliczanie procentu pokrycia
                var total = entries_1.length || 1;
                var coveragePercent = Math.round(((covered_1 + gapFilled_1 + techRequired_1) / total) * 100);
                setCoverageStats({
                    coveragePercent: coveragePercent,
                    confidenceScore: ((_b = data_1.meta) === null || _b === void 0 ? void 0 : _b.confidenceScore) || 0,
                    objectType: ((_c = data_1.meta) === null || _c === void 0 ? void 0 : _c.objectType) || '',
                    covered: covered_1,
                    needsQuantity: needsQuantity_1,
                    gapFilled: gapFilled_1,
                    techRequired: techRequired_1,
                    missing: missing_1
                });
                setIsLoading(false);
            }
            else {
                setError("Nie znaleziono ScopeManifest dla tego projektu.");
                setIsLoading(false);
            }
        }, function (err) {
            console.error(err);
            setError(err.message);
            setIsLoading(false);
        });
        return function () { return unsub(); };
    }, [tenderId]);
    // Oznaczanie elementu do ponownej weryfikacji przez Mózg
    var markAsNeedsReview = function (elementId) { return __awaiter(_this, void 0, void 0, function () {
        var updatedCoverage, e_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!tenderId || !manifest)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    updatedCoverage = manifest.coverageStatus.map(function (cov) {
                        if (cov.elementId === elementId) {
                            return __assign(__assign({}, cov), { status: 'NEEDS_REVIEW', lastUpdatedAt: new Date().toISOString() });
                        }
                        return cov;
                    });
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "tenders/".concat(tenderId, "/scopeManifest"), 'main'), {
                            coverageStatus: updatedCoverage
                        })];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    e_1 = _a.sent();
                    console.error("Błąd zapisu statusu re-analizy:", e_1);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    // Odpowiedź użytkownika na wstrzymane pytanie od Roju
    var answerQuestion = function (elementId, value, unit) { return __awaiter(_this, void 0, void 0, function () {
        var updatedCoverage, e_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!tenderId || !manifest)
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    updatedCoverage = manifest.coverageStatus.map(function (cov) {
                        if (cov.elementId === elementId) {
                            return __assign(__assign({}, cov), { status: 'COVERED', quantityEstimated: value, quantitySource: 'MANUAL', pendingQuestion: "", lastUpdatedAt: new Date().toISOString() });
                        }
                        return cov;
                    });
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, "tenders/".concat(tenderId, "/scopeManifest"), 'main'), {
                            coverageStatus: updatedCoverage
                        })];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    e_2 = _a.sent();
                    console.error("Błąd zapisu odpowiedzi użytkownika:", e_2);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    return {
        manifest: manifest,
        isLoading: isLoading,
        error: error,
        heatMap: heatMap,
        pendingQuestions: pendingQuestions,
        coverageStats: coverageStats,
        markAsNeedsReview: markAsNeedsReview,
        answerQuestion: answerQuestion
    };
}
