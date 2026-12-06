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
exports.POST = POST;
// src/app/api/warehouse-capacity-alert/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var rawBody, settingsSnap, settings, recipients, transporter, locationsToAlert, updaterName, hasCritical, senderString, subject, htmlContent, error_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    rawBody = _b.sent();
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 2:
                    settingsSnap = _b.sent();
                    if (!settingsSnap.exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, message: "Brak dokumentu ustawień settings/system" }, { status: 200 })];
                    }
                    settings = settingsSnap.data() || {};
                    recipients = settings.capacityAlertRecipients || [];
                    if (recipients.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: false,
                                message: "Brak zdefiniowanych adresów e-mail do powiadomień w Ustawieniach Systemu."
                            }, { status: 200 })];
                    }
                    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
                        console.warn("Brak konfiguracji EMAIL_USER / EMAIL_PASS w środowisku!");
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: false,
                                message: "Brak zmiennych EMAIL_USER/EMAIL_PASS w środowisku serwera."
                            }, { status: 200 })];
                    }
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    locationsToAlert = Array.isArray(rawBody.locations) && rawBody.locations.length > 0
                        ? rawBody.locations
                        : [
                            {
                                name: rawBody.locationName || rawBody.name || "Strefa magazynowa",
                                totalCapacity: rawBody.totalCapacity || 0,
                                currentOccupied: rawBody.currentOccupied || 0,
                                fillPercentage: (_a = rawBody.fillPercentage) !== null && _a !== void 0 ? _a : (rawBody.totalCapacity > 0 ? Math.round((rawBody.currentOccupied / rawBody.totalCapacity) * 100) : 0),
                                thresholdType: rawBody.thresholdType,
                                categories: rawBody.categories,
                                criticalThreshold: rawBody.criticalThreshold || 85,
                                alertThreshold: rawBody.alertThreshold || 70
                            }
                        ];
                    updaterName = rawBody.updaterName || "Magazynier / Użytkownik";
                    hasCritical = locationsToAlert.some(function (l) { return (l.thresholdType === "CRITICAL" || l.fillPercentage >= (l.criticalThreshold || 85)); });
                    senderString = "\"PESAM Magazyn - Alerty Pojemno\u015Bci\" <".concat(process.env.EMAIL_USER, ">");
                    subject = locationsToAlert.length === 1
                        ? "".concat(hasCritical ? '🚨 [KRYTYCZNE PRZEPEŁNIENIE]' : '⚠️ [OSTRZEŻENIE O ZAPEŁNIENIU]', " Magazyn PESAM: ").concat(locationsToAlert[0].name, " (").concat(locationsToAlert[0].fillPercentage, "%)")
                        : "".concat(hasCritical ? '🚨 [KRYTYCZNY ALERT]' : '⚠️ [ALERT ZAPEŁNIENIA]', " Magazyn PESAM: Przepe\u0142nienie stref magazynowych (").concat(locationsToAlert.length, " stref)");
                    htmlContent = "\n            <div style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width:650px; margin:0 auto; background:#f8fafc; padding:24px; border-radius:16px; border:1px solid #e2e8f0;\">\n                <div style=\"background: ".concat(hasCritical ? 'linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)' : 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)', "; color:#fff; padding:22px; border-radius:12px; text-align:center; box-shadow:0 4px 12px rgba(0,0,0,0.1);\">\n                    <div style=\"font-size:32px; margin-bottom:6px;\">").concat(hasCritical ? '🚨' : '⚠️', "</div>\n                    <h2 style=\"margin:0; font-size:18px; text-transform:uppercase; letter-spacing:1px; font-weight:900;\">\n                        ").concat(hasCritical ? 'Krytyczne Przepełnienie Stref Magazynowych' : 'Wysokie Zapełnienie Stref Magazynowych (JPP)', "\n                    </h2>\n                    <p style=\"margin:6px 0 0; font-size:13px; opacity:0.95;\">\n                        Alert wygenerowany dla <b>").concat(locationsToAlert.length, "</b> ").concat(locationsToAlert.length === 1 ? 'strefy magazynowej' : 'stref magazynowych', " przez: <b>").concat(updaterName, "</b>.\n                    </p>\n                </div>\n\n                <div style=\"background:#ffffff; padding:20px; margin-top:16px; border-radius:12px; border:1px solid #e2e8f0;\">\n                    ").concat(locationsToAlert.map(function (loc) {
                        var isLocCritical = loc.thresholdType === "CRITICAL" || loc.fillPercentage >= (loc.criticalThreshold || 85);
                        var free = Math.round(Math.max(0, loc.totalCapacity - loc.currentOccupied) * 100) / 100;
                        return "\n                            <div style=\"padding:14px 0; border-bottom:1px solid #f1f5f9;\">\n                                <div style=\"display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;\">\n                                    <span style=\"font-size:15px; font-weight:bold; color:#0f172a;\">\uD83D\uDCCD ".concat(loc.name, "</span>\n                                    <span style=\"font-size:11px; font-weight:900; padding:2px 8px; border-radius:12px; background:").concat(isLocCritical ? '#fee2e2' : '#fef3c7', "; color:").concat(isLocCritical ? '#991b1b' : '#92400e', ";\">\n                                        ").concat(loc.fillPercentage, "% pojemno\u015Bci (").concat(isLocCritical ? 'KRYTYCZNE' : 'OSTRZEŻENIE', ")\n                                    </span>\n                                </div>\n                                <table style=\"width:100%; font-size:12px; color:#475569;\">\n                                    <tr>\n                                        <td style=\"width:50%;\"><b>Zaj\u0119to\u015B\u0107:</b> ").concat(loc.currentOccupied, " z ").concat(loc.totalCapacity, " JPP</td>\n                                        <td style=\"width:50%; color:#059669;\"><b>Wolne:</b> ").concat(free, " JPP</td>\n                                    </tr>\n                                    ").concat(loc.categories && loc.categories.length > 0 ? "\n                                    <tr>\n                                        <td colspan=\"2\" style=\"padding-top:4px; font-size:11px; color:#64748b;\">Kategorie: ".concat(loc.categories.join(', '), "</td>\n                                    </tr>") : '', "\n                                </table>\n                            </div>\n                        ");
                    }).join(''), "\n\n                    <div style=\"margin-top:16px; padding:12px 16px; background:").concat(hasCritical ? '#fef2f2' : '#fffbeb', "; border-radius:8px; border-left:4px solid ").concat(hasCritical ? '#ef4444' : '#f59e0b', ";\">\n                        <p style=\"margin:0; font-size:12px; color:").concat(hasCritical ? '#991b1b' : '#92400e', "; line-height:1.5;\">\n                            <b>Zalecenie dyspozytorskie:</b> Ogranicz lub wstrzymaj nowe dostawy i zwroty resztek budowlanych do powy\u017Cszych stref do czasu zwolnienia miejsc paletowych (JPP).\n                        </p>\n                    </div>\n                </div>\n\n                <div style=\"margin-top:16px; text-align:center; font-size:11px; color:#94a3b8;\">\n                    Wiadomo\u015B\u0107 wygenerowana z panelu g\u0142\u00F3wnego <b>PESAM System Magazynowy</b> \u00B7 <a href=\"https://pesam-magazyn--pesam-system-81165.europe-west4.hosted.app/dashboard\" style=\"color:#2563eb; text-decoration:none;\">Otw\u00F3rz Pulpit</a>\n                </div>\n            </div>\n        ");
                    return [4 /*yield*/, transporter.sendMail({
                            from: senderString,
                            to: recipients.join(', '),
                            subject: subject,
                            html: htmlContent
                        })];
                case 3:
                    _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            message: "Pomy\u015Blnie wys\u0142ano alert na adresy: ".concat(recipients.join(', '))
                        }, { status: 200 })];
                case 4:
                    error_1 = _b.sent();
                    console.error("Błąd wysyłki alertu pojemności magazynu:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
