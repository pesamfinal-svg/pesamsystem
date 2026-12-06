"use strict";
// src/app/api/plac/agents/orders/a2a/route.ts
// Agent Zamówień — Serwer A2A (Google Agent-to-Agent Protocol)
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
exports.maxDuration = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var sdk_1 = require("@a2a-js/sdk");
var a2aHelper_1 = require("@/lib/agents/a2aHelper");
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, userMessage, ordersSnap, orders_2, filtered, matchedSiteName, _loop_1, _i, orders_1, ord, state_1, speechReply, topOrder, count, sitesSummary, taskId, task, error_1, task;
        var _a, _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _d.sent();
                    userMessage = (((_c = (_b = (_a = body.message) === null || _a === void 0 ? void 0 : _a.parts) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.text) || body.userMessage || '').toLowerCase();
                    return [4 /*yield*/, admin_1.adminDb.collection('orders')
                            .orderBy('createdAt', 'desc')
                            .limit(15)
                            .get()];
                case 2:
                    ordersSnap = _d.sent();
                    orders_2 = [];
                    ordersSnap.docs.forEach(function (doc) {
                        var data = doc.data();
                        orders_2.push({
                            id: doc.id,
                            orderId: data.orderId || doc.id.slice(0, 6).toUpperCase(),
                            siteName: data.siteName || 'Nieokreślona budowa',
                            orderedByName: data.orderedByName || data.orderedBy || 'Kierownik',
                            status: data.status || 'W REALIZACJI',
                            createdAt: data.createdAt || '',
                            itemsCount: Array.isArray(data.items) ? data.items.length : 0,
                            items: Array.isArray(data.items) ? data.items.slice(0, 5) : []
                        });
                    });
                    filtered = orders_2;
                    matchedSiteName = '';
                    _loop_1 = function (ord) {
                        if (ord.siteName && userMessage.includes(ord.siteName.toLowerCase())) {
                            matchedSiteName = ord.siteName;
                            filtered = orders_2.filter(function (o) { return o.siteName.toLowerCase() === ord.siteName.toLowerCase(); });
                            return "break";
                        }
                    };
                    for (_i = 0, orders_1 = orders_2; _i < orders_1.length; _i++) {
                        ord = orders_1[_i];
                        state_1 = _loop_1(ord);
                        if (state_1 === "break")
                            break;
                    }
                    speechReply = '';
                    if (filtered.length === 0) {
                        speechReply = matchedSiteName
                            ? "Nie ma obecnie aktywnych zam\u00F3wie\u0144 dla budowy ".concat(matchedSiteName, ".")
                            : 'Brak zarejestrowanych zamówień na dzisiaj.';
                    }
                    else if (matchedSiteName) {
                        topOrder = filtered[0];
                        speechReply = "Dla budowy ".concat(matchedSiteName, " mamy zam\u00F3wienie nr ").concat(topOrder.orderId, " z ").concat(topOrder.itemsCount, " pozycjami. Status: ").concat(topOrder.status.toLowerCase(), ".");
                    }
                    else {
                        count = filtered.length;
                        sitesSummary = Array.from(new Set(filtered.map(function (o) { return o.siteName; }))).slice(0, 3).join(', ');
                        speechReply = "Mamy ".concat(count, " zam\u00F3wie\u0144 na dzisiaj, m.in. na budowy: ").concat(sitesSummary, ". Podsumowanie masz na ekranie.");
                    }
                    taskId = "task_ord_".concat(Date.now());
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: taskId,
                        state: sdk_1.TaskState.TASK_STATE_COMPLETED,
                        messageText: speechReply,
                        data: {
                            totalOrders: filtered.length,
                            siteFilter: matchedSiteName || null,
                            orders: filtered.slice(0, 6)
                        },
                        metadata: {
                            action: 'ORDERS_FOUND',
                            quickReplies: ['Pokaż wszystkie zlecenia', 'Otwórz moduł zamówień']
                        }
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task)];
                case 3:
                    error_1 = _d.sent();
                    console.error('[OrdersAgent] Błąd serwera A2A:', error_1);
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: "task_err_".concat(Date.now()),
                        state: sdk_1.TaskState.TASK_STATE_FAILED,
                        messageText: 'Nie udało się pobrać zamówień. Spróbuj ponownie.'
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
