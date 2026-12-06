"use strict";
// src/app/api/site-expenses/route.ts
// API do pobierania oraz zatwierdzania / odrzucania / edycji wpisów `site_expenses`
// przez Magazyniera / Konserwatora (niezależnie od rozliczeń WZ i KSeF w Biurze).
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
exports.runtime = void 0;
exports.GET = GET;
exports.PATCH = PATCH;
exports.DELETE = DELETE;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
exports.runtime = 'nodejs';
function GET(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, statusFilter_1, siteIdFilter_1, snap, records, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    searchParams = new URL(req.url).searchParams;
                    statusFilter_1 = searchParams.get('status');
                    siteIdFilter_1 = searchParams.get('siteId');
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('site_expenses')
                            .limit(400)
                            .get()];
                case 1:
                    snap = _a.sent();
                    records = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    if (statusFilter_1) {
                        records = records.filter(function (r) { return r.approval_status === statusFilter_1; });
                    }
                    if (siteIdFilter_1) {
                        records = records.filter(function (r) { return r.siteId === siteIdFilter_1; });
                    }
                    records.sort(function (a, b) {
                        var da = a.createdAt || a.date || '';
                        var dbStr = b.createdAt || b.date || '';
                        return dbStr.localeCompare(da);
                    });
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            count: records.length,
                            data: records,
                        })];
                case 2:
                    err_1 = _a.sent();
                    console.error('[API /api/site-expenses GET] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, data: [], error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd pobierania wydatków budowy.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function PATCH(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, id, action, title, category, amount, notes, rejectedReason, actorUid, actorName, ref, snap, nowIso, updates, updatedSnap, err_2;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 5, , 6]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _b.sent();
                    _a = body, id = _a.id, action = _a.action, title = _a.title, category = _a.category, amount = _a.amount, notes = _a.notes, rejectedReason = _a.rejectedReason, actorUid = _a.actorUid, actorName = _a.actorName;
                    if (!id || !action) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wymagane pola: id, action.' }, { status: 400 })];
                    }
                    ref = admin_1.adminDb.collection('site_expenses').doc(id);
                    return [4 /*yield*/, ref.get()];
                case 2:
                    snap = _b.sent();
                    if (!snap.exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Nie znaleziono wpisu wydatku.' }, { status: 404 })];
                    }
                    nowIso = new Date().toISOString();
                    updates = {
                        updatedAt: nowIso,
                    };
                    if (title !== undefined)
                        updates.title = String(title).trim();
                    if (category !== undefined)
                        updates.category = String(category).trim();
                    if (notes !== undefined)
                        updates.notes = String(notes).trim();
                    if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) {
                        updates.amount = Math.round(amount * 100) / 100;
                        if (updates.amount > 0)
                            updates.awaiting_amount = false;
                    }
                    if (action === 'APPROVE') {
                        updates.approval_status = 'APPROVED';
                        updates.approvedByUid = actorUid || '';
                        updates.approvedByName = actorName || 'Konserwator / Magazyn';
                        updates.approvedAt = nowIso;
                        updates.rejectedReason = null;
                    }
                    else if (action === 'REJECT') {
                        updates.approval_status = 'REJECTED';
                        updates.rejectedByUid = actorUid || '';
                        updates.rejectedByName = actorName || 'Konserwator / Magazyn';
                        updates.rejectedAt = nowIso;
                        updates.rejectedReason = (rejectedReason || '').trim() || null;
                    }
                    return [4 /*yield*/, ref.update(updates)];
                case 3:
                    _b.sent();
                    return [4 /*yield*/, ref.get()];
                case 4:
                    updatedSnap = _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            data: __assign({ id: updatedSnap.id }, updatedSnap.data()),
                        })];
                case 5:
                    err_2 = _b.sent();
                    console.error('[API /api/site-expenses PATCH] Error:', err_2);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd aktualizacji wydatku.' }, { status: 500 })];
                case 6: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, id, ref, snap, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    searchParams = new URL(req.url).searchParams;
                    id = searchParams.get('id');
                    if (!id) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wymagany parametr query: id.' }, { status: 400 })];
                    }
                    ref = admin_1.adminDb.collection('site_expenses').doc(id);
                    return [4 /*yield*/, ref.get()];
                case 1:
                    snap = _a.sent();
                    if (!snap.exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Nie znaleziono wpisu wydatku.' }, { status: 404 })];
                    }
                    return [4 /*yield*/, ref.delete()];
                case 2:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            message: "Usuni\u0119to paragon / wydatek (".concat(id, ")."),
                        })];
                case 3:
                    err_3 = _a.sent();
                    console.error('[API /api/site-expenses DELETE] Error:', err_3);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd usuwania wydatku.' }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
