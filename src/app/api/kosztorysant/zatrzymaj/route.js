"use strict";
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
exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
exports.dynamic = "force-dynamic";
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, tenderRef, tasksRef, techTasksRef, batch_1, _a, activeTasksSnap, activeTechTasksSnap, e_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    tenderId = (_b.sent()).tenderId;
                    console.log("[AWARYJNY STOP \uD83D\uDED1] Zatrzymywanie ca\u0142ego Roju (Kosztorysant + Technolog): ".concat(tenderId));
                    if (!tenderId) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak tenderId" }, { status: 400 })];
                    }
                    tenderRef = admin_1.adminDb.collection("tenders").doc(tenderId);
                    tasksRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks"));
                    techTasksRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog_tasks"));
                    batch_1 = admin_1.adminDb.batch();
                    // 1. Zmiana statusu głównego projektu na HALTED
                    batch_1.update(tenderRef, {
                        status: "HALTED",
                        updatedAt: new Date()
                    });
                    // 2. Zamrożenie stanów obu Mózgów (żeby nie podejmowały nowych akcji)
                    batch_1.set(admin_1.adminDb.collection("tenders/".concat(tenderId, "/brain")).doc("main"), { phase: "HALTED" }, { merge: true });
                    batch_1.set(admin_1.adminDb.collection("tenders/".concat(tenderId, "/technolog")).doc("main"), { phase: "HALTED" }, { merge: true });
                    return [4 /*yield*/, Promise.all([
                            tasksRef.where("status", "in", ["PENDING", "IN_PROGRESS"]).get(),
                            techTasksRef.where("status", "in", ["PENDING", "IN_PROGRESS"]).get()
                        ])];
                case 2:
                    _a = _b.sent(), activeTasksSnap = _a[0], activeTechTasksSnap = _a[1];
                    console.log("[AWARYJNY STOP \uD83D\uDED1] Wykryto ".concat(activeTasksSnap.size, " zada\u0144 Kosztorysanta i ").concat(activeTechTasksSnap.size, " zada\u0144 Technologa do anulowania."));
                    // 4. Anulowanie zadań Kosztorysanta
                    activeTasksSnap.docs.forEach(function (doc) {
                        batch_1.update(doc.ref, {
                            status: "ERROR",
                            rawResult: { error: "CANCELLED_BY_USER", message: "Zadanie Kosztorysanta przerwane awaryjnie przez użytkownika." },
                            processedByBrain: true, // Blokujemy, by Mózg już do tego nie zaglądał
                            updatedAt: new Date()
                        });
                    });
                    // 5. Anulowanie zadań Technologa
                    activeTechTasksSnap.docs.forEach(function (doc) {
                        batch_1.update(doc.ref, {
                            status: "ERROR",
                            rawResult: { error: "CANCELLED_BY_USER", message: "Zadanie Technologa przerwane awaryjnie przez użytkownika." },
                            processedByTechnolog: true, // Blokujemy, by Technolog już do tego nie zaglądał
                            updatedAt: new Date()
                        });
                    });
                    return [4 /*yield*/, batch_1.commit()];
                case 3:
                    _b.sent();
                    console.log("[AWARYJNY STOP \uD83D\uDED1] R\u00F3j pomy\u015Blnie i ca\u0142kowicie zamro\u017Cony.");
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            cancelledTasksCount: activeTasksSnap.size + activeTechTasksSnap.size
                        })];
                case 4:
                    e_1 = _b.sent();
                    console.error("[AWARYJNY STOP 🛑] ❌ Błąd zatrzymywania:", e_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: e_1.message }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
