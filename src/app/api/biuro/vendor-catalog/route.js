"use strict";
// src/app/api/biuro/vendor-catalog/route.ts
//
// Endpoint do zarządzania rzeczywistymi dialektami hurtowni w vendor_catalogs/{nip}/items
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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runtime = void 0;
exports.GET = GET;
exports.POST = POST;
exports.DELETE = DELETE;
var server_1 = require("next/server");
var vendor_memory_agent_1 = require("@/lib/biuro/normalization/vendor-memory.agent");
exports.runtime = 'nodejs';
function GET(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, nip, _a, vendors, rules, err_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    searchParams = new URL(req.url).searchParams;
                    nip = searchParams.get('nip') || undefined;
                    return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.fetchAllFromFirestore(nip)];
                case 1:
                    _a = _b.sent(), vendors = _a.vendors, rules = _a.rules;
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            count: rules.length,
                            vendors: vendors,
                            data: rules,
                        })];
                case 2:
                    err_1 = _b.sent();
                    console.error('[API /api/biuro/vendor-catalog GET] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_1.message }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, vendorName, item, err_2;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _b.sent();
                    _a = body, vendorName = _a.vendorName, item = __rest(_a, ["vendorName"]);
                    if (!item.vendor_nip || !item.vendor_raw_name || !item.canonical_name) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pola: vendor_nip, vendor_raw_name, canonical_name.' }, { status: 400 })];
                    }
                    return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.saveLearnedRule(item, vendorName)];
                case 2:
                    _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            message: "Zapisano regu\u0142\u0119 dialektu dla NIP ".concat(item.vendor_nip),
                            data: item,
                        })];
                case 3:
                    err_2 = _b.sent();
                    console.error('[API /api/biuro/vendor-catalog POST] Error:', err_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_2.message }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, nip, key, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    searchParams = new URL(req.url).searchParams;
                    nip = searchParams.get('nip');
                    key = searchParams.get('key');
                    if (!nip || !key) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane parametry query: nip oraz key.' }, { status: 400 })];
                    }
                    return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.deleteRule(nip, key)];
                case 1:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            message: "Usuni\u0119to regu\u0142\u0119 ".concat(key, " dla NIP ").concat(nip, "."),
                        })];
                case 2:
                    err_3 = _a.sent();
                    console.error('[API /api/biuro/vendor-catalog DELETE] Error:', err_3);
                    return [2 /*return*/, server_1.NextResponse.json({ error: err_3.message }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
