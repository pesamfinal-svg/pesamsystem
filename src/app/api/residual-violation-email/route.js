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
// src/app/api/residual-violation-email/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, siteName, driverName, documentDate, voiceTranscription, violations, settingsSnap, settings, recipients, transporter, senderString, subject, rowsHtml, htmlContent, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _a.sent();
                    siteName = body.siteName, driverName = body.driverName, documentDate = body.documentDate, voiceTranscription = body.voiceTranscription, violations = body.violations;
                    if (!violations || violations.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: true, message: "Brak naruszeń do zaraportowania" }, { status: 200 })];
                    }
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 2:
                    settingsSnap = _a.sent();
                    if (!settingsSnap.exists) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, message: "Brak dokumentu ustawień settings/system" }, { status: 200 })];
                    }
                    settings = settingsSnap.data() || {};
                    recipients = settings.residualAlertRecipients || [];
                    if (recipients.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                message: "Brak zdefiniowanych odbiorców alertów w Ustawieniach Systemu."
                            }, { status: 200 })];
                    }
                    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
                        console.warn("Brak konfiguracji EMAIL_USER / EMAIL_PASS w środowisku!");
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: false,
                                message: "Brak zmiennych EMAIL_USER/EMAIL_PASS w środowisku."
                            }, { status: 200 })];
                    }
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    senderString = "\"PESAM System AI - Alerty Zwrot\u00F3w\" <".concat(process.env.EMAIL_USER, ">");
                    subject = "\uD83D\uDEA8 [ALERT AI PESAM] Naruszenie regu\u0142 zwrotu resztek \u00B7 Budowa: ".concat(siteName || "Nieokreślona", " \u00B7 Kierowca: ").concat(driverName || "Kierowca");
                    rowsHtml = violations.map(function (v, idx) { return "\n            <tr style=\"border-bottom:1px solid #fee2e2; background-color: ".concat(idx % 2 === 0 ? '#fff' : '#fff5f5', ";\">\n                <td style=\"padding:10px 12px; font-weight:bold; color:#1e293b;\">\n                    ").concat(v.name, "\n                    ").concat(v.isWaste ? '<span style="display:inline-block; background:#fee2e2; color:#991b1b; padding:2px 6px; border-radius:4px; font-size:10px; margin-left:6px; font-weight:bold;">ODPAD</span>' : '', "\n                </td>\n                <td style=\"padding:10px 12px; color:#475569; font-size:12px;\">\n                    <b>").concat(v.category || "Pozostałości", "</b><br/>\n                    <span style=\"color:#64748b;\">").concat(v.subcategory || "-", "</span>\n                </td>\n                <td style=\"padding:10px 12px; color:#1e293b; font-weight:bold; text-align:center;\">\n                    ").concat(v.quantity, " ").concat(v.unit || "szt.", "\n                </td>\n                <td style=\"padding:10px 12px; color:#991b1b; background:#fff1f2; font-size:12px; font-weight:bold;\">\n                    \u26A0\uFE0F ").concat(v.ruleNotes || "Niezgodne z wytycznymi Szefa / Magazynu", "\n                </td>\n            </tr>\n        "); }).join("");
                    htmlContent = "\n            <div style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width:650px; margin:0 auto; background:#f8fafc; padding:24px; border-radius:16px; border:1px solid #e2e8f0;\">\n                <div style=\"background: linear-gradient(135deg, #b91c1c 0%, #ea580c 100%); color:#fff; padding:20px; border-radius:12px; text-align:center; box-shadow:0 4px 12px rgba(234, 88, 12, 0.2);\">\n                    <div style=\"font-size:28px; margin-bottom:4px;\">\uD83D\uDEA8</div>\n                    <h2 style=\"margin:0; font-size:18px; text-transform:uppercase; letter-spacing:1px; font-weight:900;\">\n                        Wykryto Naruszenie Regu\u0142 Zwrotu Resztek\n                    </h2>\n                    <p style=\"margin:6px 0 0; font-size:12px; opacity:0.9;\">\n                        Sztuczna inteligencja PESAM wykry\u0142a materia\u0142y niezgodne z wytycznymi Dyrekcji lub Magazynu.\n                    </p>\n                </div>\n\n                <div style=\"background:#ffffff; padding:20px; margin-top:16px; border-radius:12px; border:1px solid #e2e8f0;\">\n                    <table style=\"width:100%; font-size:13px; color:#334155; margin-bottom:16px; border-collapse:collapse;\">\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b; width:130px;\"><b>Budowa:</b></td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#0f172a;\">".concat(siteName || "-", "</td>\n                        </tr>\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b;\"><b>Kierowca / Zg\u0142aszaj\u0105cy:</b></td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#0f172a;\">").concat(driverName || "-", "</td>\n                        </tr>\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b;\"><b>Data zg\u0142oszenia:</b></td>\n                            <td style=\"padding:6px 0;\">").concat(documentDate || new Date().toISOString().split("T")[0], "</td>\n                        </tr>\n                    </table>\n\n                    <div style=\"margin-top:12px; margin-bottom:8px;\">\n                        <h4 style=\"margin:0 0 10px; font-size:12px; text-transform:uppercase; color:#b91c1c; letter-spacing:0.5px;\">\n                            Pozycje naruszaj\u0105ce wytyczne (").concat(violations.length, "):\n                        </h4>\n                        <table style=\"width:100%; border-collapse:collapse; border:1px solid #fecaca; border-radius:8px; overflow:hidden; font-size:13px;\">\n                            <thead>\n                                <tr style=\"background:#fee2e2; color:#7f1d1d; text-align:left; font-size:11px; text-transform:uppercase;\">\n                                    <th style=\"padding:8px 12px;\">Materia\u0142</th>\n                                    <th style=\"padding:8px 12px;\">Kategoria</th>\n                                    <th style=\"padding:8px 12px; text-align:center;\">Ilo\u015B\u0107</th>\n                                    <th style=\"padding:8px 12px;\">Pow\u00F3d / Ocena AI</th>\n                                </tr>\n                            </thead>\n                            <tbody>\n                                ").concat(rowsHtml, "\n                            </tbody>\n                        </table>\n                    </div>\n\n                    ").concat(voiceTranscription ? "\n                        <div style=\"margin-top:20px; background:#f1f5f9; border-left:4px solid #64748b; padding:12px 16px; border-radius:0 8px 8px 0;\">\n                            <p style=\"margin:0 0 4px; font-size:11px; font-weight:bold; text-transform:uppercase; color:#475569;\">\n                                \uD83C\uDF99\uFE0F Zapis nagrania g\u0142osowego kierowcy:\n                            </p>\n                            <p style=\"margin:0; font-size:12px; color:#1e293b; font-style:italic;\">\n                                \"".concat(voiceTranscription, "\"\n                            </p>\n                        </div>\n                    ") : "", "\n\n                    <div style=\"margin-top:20px; padding-top:16px; border-top:1px solid #e2e8f0; text-align:center;\">\n                        <p style=\"font-size:12px; color:#64748b; margin:0 0 10px;\">\n                            Zaloguj si\u0119 do systemu PESAM, aby zweryfikowa\u0107 szkic protoko\u0142u w zak\u0142adce Magazyniera.\n                        </p>\n                    </div>\n                </div>\n\n                <p style=\"font-size:11px; color:#94a3b8; text-align:center; margin-top:16px;\">\n                    PESAM Sp. z o.o. \u00B7 Automatyczny alert regu\u0142 AI \u00B7 System Zarz\u0105dzania Magazynem\n                </p>\n            </div>\n        ");
                    return [4 /*yield*/, transporter.sendMail({
                            from: senderString,
                            to: recipients,
                            subject: subject,
                            html: htmlContent,
                        })];
                case 3:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            message: "Wys\u0142ano alert do ".concat(recipients.length, " odbiorc\u00F3w"),
                            sentTo: recipients
                        }, { status: 200 })];
                case 4:
                    err_1 = _a.sent();
                    console.error("Błąd wysyłki alertu naruszenia reguł:", err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: err_1.message }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
