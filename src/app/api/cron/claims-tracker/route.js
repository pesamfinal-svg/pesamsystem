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
Object.defineProperty(exports, "__esModule", { value: true });
exports.GET = GET;
// src/app/api/cron/claims-tracker/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
function GET(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, key, cronSecret, now, logs, claimsSnap, _i, _a, docSnap, claim, createdAt, diffHours, currentReminderCount, refusalReport, verdictsSnap, _b, _c, docSnap, claim, verdictDyrektorAt, diffHoursVerd, error_1;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    searchParams = new URL(req.url).searchParams;
                    key = searchParams.get('key');
                    cronSecret = process.env.CRON_SECRET || 'pesam-system-cron-secret-2026';
                    if (key !== cronSecret) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak autoryzacji" }, { status: 401 })];
                    }
                    now = new Date();
                    logs = [];
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 20, , 21]);
                    return [4 /*yield*/, admin_1.adminDb.collection("claims").where("status", "==", "NOWA").get()];
                case 2:
                    claimsSnap = _d.sent();
                    _i = 0, _a = claimsSnap.docs;
                    _d.label = 3;
                case 3:
                    if (!(_i < _a.length)) return [3 /*break*/, 13];
                    docSnap = _a[_i];
                    claim = docSnap.data();
                    createdAt = new Date(claim.createdAt);
                    diffHours = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60);
                    currentReminderCount = claim.reminderCount || 0;
                    if (!(diffHours >= 24 && diffHours < 48 && currentReminderCount === 0)) return [3 /*break*/, 6];
                    return [4 /*yield*/, triggerEmail("REMINDER_1", claim)];
                case 4:
                    _d.sent();
                    return [4 /*yield*/, docSnap.ref.update({ reminderCount: 1 })];
                case 5:
                    _d.sent();
                    logs.push("Sprawa ".concat(claim.claimId, ": Wys\u0142ano przypomnienie I (24h) do Kierownika."));
                    return [3 /*break*/, 12];
                case 6:
                    if (!(diffHours >= 48 && diffHours < 72 && currentReminderCount === 1)) return [3 /*break*/, 9];
                    return [4 /*yield*/, triggerEmail("REMINDER_2", claim)];
                case 7:
                    _d.sent();
                    return [4 /*yield*/, docSnap.ref.update({ reminderCount: 2 })];
                case 8:
                    _d.sent();
                    logs.push("Sprawa ".concat(claim.claimId, ": Wys\u0142ano przypomnienie II (48h) do Kierownika."));
                    return [3 /*break*/, 12];
                case 9:
                    if (!(diffHours >= 72 && currentReminderCount < 3)) return [3 /*break*/, 12];
                    refusalReport = "RAPORT KO\u0143COWY S\u0118DZIEGO (AUTOMATYCZNY):\nKierownik budowy nie podj\u0105\u0142 wsp\u00F3\u0142pracy z Asystentem AI i nie z\u0142o\u017Cy\u0142 wyja\u015Bnie\u0144 w ustawowym terminie 72 godzin.\n\nSprawa zosta\u0142a przekazana bezpo\u015Brednio do ostatecznej decyzji Zarz\u0105du bez zezna\u0144 Kierownika.";
                    return [4 /*yield*/, docSnap.ref.update({
                            status: "W_TOKU", // Przechodzi do Szefa
                            aiReport: refusalReport,
                            reminderCount: 3 // Oznacz, że procedurę zamknięto
                        })];
                case 10:
                    _d.sent();
                    return [4 /*yield*/, triggerEmail("REFUSAL", claim)];
                case 11:
                    _d.sent();
                    logs.push("Sprawa ".concat(claim.claimId, ": Kierownik zignorowa\u0142 spraw\u0119 (72h). Przekazano do Szefa."));
                    _d.label = 12;
                case 12:
                    _i++;
                    return [3 /*break*/, 3];
                case 13: return [4 /*yield*/, admin_1.adminDb.collection("claims").where("status", "==", "DO_AKCEPTACJI").get()];
                case 14:
                    verdictsSnap = _d.sent();
                    _b = 0, _c = verdictsSnap.docs;
                    _d.label = 15;
                case 15:
                    if (!(_b < _c.length)) return [3 /*break*/, 19];
                    docSnap = _c[_b];
                    claim = docSnap.data();
                    verdictDyrektorAt = claim.verdictDyrektorAt ? new Date(claim.verdictDyrektorAt) : new Date(claim.createdAt);
                    diffHoursVerd = (now.getTime() - verdictDyrektorAt.getTime()) / (1000 * 60 * 60);
                    if (!(diffHoursVerd >= 72)) return [3 /*break*/, 18];
                    // Auto-akceptacja po 72h: kopiujemy wyrok Dyrektora jako ostateczny i zamykamy
                    return [4 /*yield*/, docSnap.ref.update({
                            status: "ZAMKNIETA",
                            decisionInternal: claim.decisionInternalDyrektor || "Zatwierdzono automatycznie z powodu braku zmian.",
                            decisionWarehouse: claim.decisionWarehouseDyrektor || "Zatwierdzono automatycznie z powodu braku zmian.",
                            autoAcceptedAt: new Date().toISOString()
                        })];
                case 16:
                    // Auto-akceptacja po 72h: kopiujemy wyrok Dyrektora jako ostateczny i zamykamy
                    _d.sent();
                    // Wysyłamy ostateczny mail o zamknięciu sprawy
                    return [4 /*yield*/, triggerEmail("VERDICT_FINAL", __assign(__assign({}, claim), { status: "ZAMKNIETA" }))];
                case 17:
                    // Wysyłamy ostateczny mail o zamknięciu sprawy
                    _d.sent();
                    logs.push("Sprawa ".concat(claim.claimId, ": Wyrok Dyrektora zatwierdzony automatycznie po 72h."));
                    _d.label = 18;
                case 18:
                    _b++;
                    return [3 /*break*/, 15];
                case 19: return [2 /*return*/, server_1.NextResponse.json({ success: true, executedAt: now.toISOString(), logs: logs })];
                case 20:
                    error_1 = _d.sent();
                    console.error("Błąd skryptu Cron Tracker:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 21: return [2 /*return*/];
            }
        });
    });
}
// Funkcja pomocnicza wywołująca lokalny moduł e-mail
function triggerEmail(type, claim) {
    return __awaiter(this, void 0, void 0, function () {
        var siteUrl, e_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
                    return [4 /*yield*/, fetch("".concat(siteUrl, "/api/claims-email"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                type: type,
                                claimId: claim.claimId,
                                inventoryName: claim.inventoryName,
                                inventoryNumber: claim.inventoryNumber,
                                siteName: claim.siteName,
                                managerUid: ((_a = claim.assignedManagers) === null || _a === void 0 ? void 0 : _a[0]) || null,
                                managerName: claim.reportedByName || "Kierownik",
                                reportText: claim.aiReport || ""
                            })
                        })];
                case 1:
                    _b.sent();
                    return [3 /*break*/, 3];
                case 2:
                    e_1 = _b.sent();
                    console.error("Błąd pomocniczej wysyłki maila przez Cron:", e_1);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    });
}
