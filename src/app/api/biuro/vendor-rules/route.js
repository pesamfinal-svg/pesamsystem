"use strict";
// src/app/api/biuro/vendor-rules/route.ts
// API do zarządzania regułami dostawców w języku naturalnym (`biuro_vendor_rules`)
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
exports.POST = POST;
exports.DELETE = DELETE;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
exports.runtime = 'nodejs';
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
function GET() {
    return __awaiter(this, void 0, void 0, function () {
        var snap, data, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, admin_1.adminDb
                            .collection('biuro_vendor_rules')
                            .orderBy('updated_at', 'desc')
                            .limit(100)
                            .get()];
                case 1:
                    snap = _a.sent();
                    data = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, count: data.length, data: data })];
                case 2:
                    err_1 = _a.sent();
                    console.error('[API /api/biuro/vendor-rules GET] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, count: 0, data: [], error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd odczytu reguł dostawców.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, rule_text_pl, vendor_name_pattern, vendor_nip, wz_mode, split_by_site, parsedName, parsedNip, parsedMode, parsedSplit, aiRes, parsed, aiErr_1, now, record, docRef, err_2;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 7, , 8]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _b.sent();
                    _a = body, rule_text_pl = _a.rule_text_pl, vendor_name_pattern = _a.vendor_name_pattern, vendor_nip = _a.vendor_nip, wz_mode = _a.wz_mode, split_by_site = _a.split_by_site;
                    if (!rule_text_pl || !rule_text_pl.trim()) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pole: rule_text_pl' }, { status: 400 })];
                    }
                    parsedName = (vendor_name_pattern === null || vendor_name_pattern === void 0 ? void 0 : vendor_name_pattern.trim()) || '';
                    parsedNip = (vendor_nip === null || vendor_nip === void 0 ? void 0 : vendor_nip.replace(/\D/g, '')) || null;
                    parsedMode = wz_mode;
                    parsedSplit = typeof split_by_site === 'boolean' ? split_by_site : false;
                    if (!(!parsedName || !parsedMode)) return [3 /*break*/, 5];
                    _b.label = 2;
                case 2:
                    _b.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash-lite',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            text: "Przeanalizuj instrukcj\u0119 ksi\u0119gowej/biura dotycz\u0105c\u0105 sposobu fakturowania dostawcy:\n\"".concat(rule_text_pl.trim(), "\"\n\nWyci\u0105gnij:\n1. vendor_name_pattern: kr\u00F3tka nazwa lub fragment nazwy dostawcy (np. \"CMB\", \"OGRODNIK\", \"ORLEN\").\n2. vendor_nip: same cyfry NIP je\u015Bli podano, inaczej pusty string.\n3. wz_mode: jeden z:\n   - \"REQUIRE_WZ_REF\": dostawca wystawia WZ i wypisuje numery WZ na fakturze.\n   - \"AGGREGATE_WZ_NO_REF\": dostawca wystawia WZ, ale faktur\u0119 zbiorcz\u0105 robi bez numer\u00F3w WZ (sumuje pozycje).\n   - \"DIRECT_NO_WZ\": zakup bezpo\u015Bredni bez WZ (np. stacja paliw, market).\n   - \"SUBCONTRACTOR_SERVICE\": us\u0142uga podwykonawcy (robocizna, monta\u017C, najem \u2014 nie wymaga WZ).\n4. split_by_site: true je\u015Bli w regule wspomniano podzia\u0142 na budowy na fakturze zbiorczej."),
                                        },
                                    ],
                                },
                            ],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        vendor_name_pattern: { type: genai_1.Type.STRING },
                                        vendor_nip: { type: genai_1.Type.STRING },
                                        wz_mode: { type: genai_1.Type.STRING },
                                        split_by_site: { type: genai_1.Type.BOOLEAN },
                                    },
                                    required: ['vendor_name_pattern', 'wz_mode', 'split_by_site'],
                                },
                            },
                        })];
                case 3:
                    aiRes = _b.sent();
                    parsed = JSON.parse(aiRes.text || '{}');
                    if (!parsedName && parsed.vendor_name_pattern) {
                        parsedName = String(parsed.vendor_name_pattern).trim();
                    }
                    if (!parsedNip && parsed.vendor_nip) {
                        parsedNip = String(parsed.vendor_nip).replace(/\D/g, '') || null;
                    }
                    if (!parsedMode && parsed.wz_mode) {
                        parsedMode = parsed.wz_mode;
                    }
                    if (typeof split_by_site !== 'boolean' && typeof parsed.split_by_site === 'boolean') {
                        parsedSplit = parsed.split_by_site;
                    }
                    return [3 /*break*/, 5];
                case 4:
                    aiErr_1 = _b.sent();
                    console.warn('[vendor-rules] AI parse fallback:', aiErr_1);
                    return [3 /*break*/, 5];
                case 5:
                    now = new Date().toISOString();
                    record = {
                        vendor_name_pattern: (parsedName || 'OGÓLNA').toUpperCase(),
                        vendor_nip: parsedNip,
                        rule_text_pl: rule_text_pl.trim(),
                        wz_mode: parsedMode || 'AGGREGATE_WZ_NO_REF',
                        split_by_site: parsedSplit,
                        is_active: true,
                        created_at: now,
                        updated_at: now,
                    };
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').add(record)];
                case 6:
                    docRef = _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, id: docRef.id, data: __assign({ id: docRef.id }, record) })];
                case 7:
                    err_2 = _b.sent();
                    console.error('[API /api/biuro/vendor-rules POST] Error:', err_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd zapisywania reguły dostawcy.' }, { status: 500 })];
                case 8: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, id, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    searchParams = new URL(req.url).searchParams;
                    id = searchParams.get('id');
                    if (!id) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagany parametr: id' }, { status: 400 })];
                    }
                    return [4 /*yield*/, admin_1.adminDb.collection('biuro_vendor_rules').doc(id).delete()];
                case 1:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true })];
                case 2:
                    err_3 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ error: (err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd usuwania reguły.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
