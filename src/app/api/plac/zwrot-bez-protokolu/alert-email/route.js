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
// src/app/api/plac/zwrot-bez-protokolu/alert-email/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, protocolId, siteName, driverName, _a, reasonForNoProtocol, _b, items, _c, photoUrls, _d, aiConversationTranscript, _e, bypassCode, _f, suggestedNewRule, settingsSnap, settings, configuredBypass, providedBypass, recipients, transporter, hasTransfer, hasViolations, subject, rowsHtml, photosHtml, transcriptHtml, htmlContent, error_1;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _g.sent();
                    protocolId = body.protocolId, siteName = body.siteName, driverName = body.driverName, _a = body.reasonForNoProtocol, reasonForNoProtocol = _a === void 0 ? "Nie określono" : _a, _b = body.items, items = _b === void 0 ? [] : _b, _c = body.photoUrls, photoUrls = _c === void 0 ? [] : _c, _d = body.aiConversationTranscript, aiConversationTranscript = _d === void 0 ? "" : _d, _e = body.bypassCode, bypassCode = _e === void 0 ? "" : _e, _f = body.suggestedNewRule, suggestedNewRule = _f === void 0 ? "" : _f;
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 2:
                    settingsSnap = _g.sent();
                    settings = settingsSnap.exists ? (settingsSnap.data() || {}) : {};
                    configuredBypass = (settings.noProtocolBypassCode || "jebacto").trim().toLowerCase();
                    providedBypass = bypassCode.trim().toLowerCase();
                    // 2. KOD ZABEZPIECZAJĄCY (BYPASS)
                    // Jeśli podano poprawny kod (np. "jebacto"), celowo powstrzymujemy wysyłkę e-maila
                    if (providedBypass && providedBypass === configuredBypass) {
                        console.log("[AlertEmail] Wysy\u0142ka e-mail dla ".concat(protocolId, " pomini\u0119ta przez kod zabezpieczaj\u0105cy: ").concat(providedBypass));
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                bypassed: true,
                                message: "Alert e-mail pominięty na podstawie kodu zabezpieczającego (bypass)."
                            }, { status: 200 })];
                    }
                    recipients = settings.noProtocolEmailRecipients || [];
                    if (recipients.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                message: "Brak zdefiniowanych odbiorców powiadomień o zwrotach bez protokołu w Ustawieniach Systemu."
                            }, { status: 200 })];
                    }
                    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
                        console.warn("Brak konfiguracji EMAIL_USER / EMAIL_PASS w środowisku!");
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: false,
                                message: "Brak zmiennych środowiskowych poczty EMAIL_USER/EMAIL_PASS."
                            }, { status: 200 })];
                    }
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    hasTransfer = items.some(function (it) { return it.isSuspectedTransfer; });
                    hasViolations = items.some(function (it) { return it.rulesCompliant === false || it.isSecured === false || it.condition === "USZKODZONY"; });
                    subject = "\uD83D\uDEA8 [PESAM PLAC] Zwrot Bez Protoko\u0142u \u00B7 ".concat(protocolId, " \u00B7 Budowa: ").concat(siteName || "Nieznana", " \u00B7 Kierowca: ").concat(driverName || "Nieznany").concat(hasTransfer ? " ⚠️ [PODEJRZENIE PRZERZUTU]" : "");
                    rowsHtml = items.map(function (it, idx) {
                        var _a;
                        var rawQty = (_a = it.quantity) !== null && _a !== void 0 ? _a : it.returnQty;
                        var itemQty = (typeof rawQty === 'number' && !isNaN(rawQty) && rawQty > 0) ? rawQty : (Number(rawQty) > 0 ? Number(rawQty) : 1);
                        return "\n            <tr style=\"border-bottom:1px solid #e2e8f0; background-color: ".concat(idx % 2 === 0 ? '#fff' : '#f8fafc', ";\">\n                <td style=\"padding:10px 12px; font-weight:bold; color:#1e293b;\">\n                    ").concat(it.name, "\n                    ").concat(it.inventoryNumber ? "<br/><span style=\"display:inline-block; background:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px; font-size:10px; font-family:monospace; font-weight:bold; margin-top:3px;\">Nr mag: ".concat(it.inventoryNumber, "</span>") : '', "\n                    ").concat(it.isSuspectedTransfer ? "<br/><span style=\"display:inline-block; background:#fef3c7; color:#92400e; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold; margin-top:3px;\">\u26A0\uFE0F Podejrzenie przerzutu</span>" : '', "\n                </td>\n                <td style=\"padding:10px 12px; color:#475569; font-size:12px;\">\n                    ").concat(it.category || "Inne", "\n                </td>\n                <td style=\"padding:10px 12px; color:#1e293b; font-weight:bold; text-align:center;\">\n                    ").concat(itemQty, " ").concat(it.unit || "szt.", "\n                </td>\n                <td style=\"padding:10px 12px; font-size:11px;\">\n                    ").concat(it.condition ? "<b style=\"color:".concat(it.condition === 'USZKODZONY' ? '#dc2626' : '#16a34a', ";\">").concat(it.condition, "</b><br/>") : '', "\n                    ").concat(it.isSecured === false ? '<span style="color:#dc2626; font-weight:bold;">Niepospinane</span><br/>' : '', "\n                    <span style=\"color:#64748b; font-style:italic;\">").concat(it.ruleNotes || "-", "</span>\n                </td>\n            </tr>\n        ");
                    }).join("");
                    photosHtml = photoUrls && photoUrls.length > 0
                        ? "\n                <div style=\"margin-top:16px; padding:12px; background:#fff; border-radius:12px; border:1px solid #e2e8f0;\">\n                    <h4 style=\"margin:0 0 10px; font-size:12px; text-transform:uppercase; color:#475569; font-weight:bold;\">\n                        \uD83D\uDCF8 Zdj\u0119cia wykonane telefonem na placu (".concat(photoUrls.length, "):\n                    </h4>\n                    <div style=\"display:flex; gap:10px; flex-wrap:wrap;\">\n                        ").concat(photoUrls.map(function (url, i) { return "\n                            <a href=\"".concat(url, "\" target=\"_blank\" style=\"display:inline-block; border-radius:8px; overflow:hidden; border:1px solid #cbd5e1;\">\n                                <img src=\"").concat(url, "\" alt=\"Foto ").concat(i + 1, "\" style=\"width:120px; height:120px; object-fit:cover; display:block;\" />\n                            </a>\n                        "); }).join(""), "\n                    </div>\n                </div>\n            ")
                        : '';
                    transcriptHtml = aiConversationTranscript
                        ? "\n                <div style=\"margin-top:16px; padding:12px; background:#0f172a; color:#f8fafc; border-radius:12px; font-family:monospace; font-size:11px; max-height:220px; overflow-y:auto; line-height:1.5; white-space:pre-wrap;\">\n                    <div style=\"color:#94a3b8; font-weight:bold; margin-bottom:6px; text-transform:uppercase; font-size:10px;\">Zapis dialogu magazyniera z asystentem AI:</div>\n                    ".concat(aiConversationTranscript, "\n                </div>\n            ")
                        : '';
                    htmlContent = "\n            <div style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width:680px; margin:0 auto; background:#f8fafc; padding:24px; border-radius:16px; border:1px solid #e2e8f0;\">\n                <div style=\"background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%); color:#fff; padding:20px; border-radius:14px; text-align:center; box-shadow:0 4px 14px rgba(67, 56, 202, 0.25);\">\n                    <div style=\"font-size:28px; margin-bottom:4px;\">\uD83C\uDF99\uFE0F \uD83D\uDEA8</div>\n                    <h2 style=\"margin:0; font-size:18px; text-transform:uppercase; letter-spacing:1px; font-weight:900;\">\n                        Zg\u0142oszenie Zwrotu Bez Protoko\u0142u (ZBP)\n                    </h2>\n                    <p style=\"margin:6px 0 0; font-size:12px; opacity:0.9;\">\n                        Na placu magazynowym PESAM przyj\u0119to materia\u0142y lub sprz\u0119t bez fizycznego protoko\u0142u z budowy.\n                    </p>\n                </div>\n\n                <div style=\"background:#ffffff; padding:18px; margin-top:16px; border-radius:14px; border:1px solid #e2e8f0;\">\n                    <table style=\"width:100%; font-size:13px; color:#334155; border-collapse:collapse;\">\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b; width:150px;\">Numer ewidencji:</td>\n                            <td style=\"padding:6px 0; font-weight:bold; font-family:monospace; color:#4338ca;\">".concat(protocolId, "</td>\n                        </tr>\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b;\">Budowa \u017Ar\u00F3d\u0142owa:</td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#0f172a;\">").concat(siteName || "Nieokreślona", "</td>\n                        </tr>\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b;\">Kierowca / Zdaj\u0105cy:</td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#0f172a;\">").concat(driverName || "Nieokreślony", "</td>\n                        </tr>\n                        <tr>\n                            <td style=\"padding:6px 0; color:#64748b;\">Pow\u00F3d braku protoko\u0142u:</td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#b45309; background:#fffbeb; padding-left:6px; border-radius:6px;\">\n                                ").concat(reasonForNoProtocol, "\n                            </td>\n                        </tr>\n                        ").concat(hasTransfer ? "\n                        <tr>\n                            <td style=\"padding:6px 0; color:#b45309; font-weight:bold;\">\u26A0\uFE0F Status alokacji:</td>\n                            <td style=\"padding:6px 0; font-weight:bold; color:#b45309;\">\n                                PODEJRZENIE PRZERZUTU SPRZ\u0118TU MI\u0118DZY BUDOWAMI (sprz\u0119t nie figurowa\u0142 w systemie na stanie tej budowy)\n                            </td>\n                        </tr>\n                        " : '', "\n                    </table>\n                </div>\n\n                ").concat(suggestedNewRule ? "\n                <div style=\"background:#eff6ff; border:1px solid #bfdbfe; border-radius:14px; padding:14px 18px; margin-top:16px;\">\n                    <div style=\"color:#1d4ed8; font-weight:900; font-size:11px; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;\">\n                        \uD83D\uDCA1 NOWA REGU\u0141A / ZG\u0141OSZENIE PROCEDURALNE OD MAGAZYNIERA (AI):\n                    </div>\n                    <div style=\"color:#1e3a8a; font-size:13px; font-weight:bold;\">\n                        \"".concat(suggestedNewRule, "\"\n                    </div>\n                    <div style=\"color:#64748b; font-size:11px; margin-top:4px;\">\n                        Asystent AI zarejestrowa\u0142 t\u0119 uwag\u0119 z dialogu. Regu\u0142a zosta\u0142a zaktualizowana w Ustawieniach Regu\u0142 Magazynu.\n                    </div>\n                </div>\n                ") : '', "\n\n                <div style=\"background:#ffffff; margin-top:16px; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden;\">\n                    <div style=\"padding:12px 16px; background:#f1f5f9; border-bottom:1px solid #e2e8f0; font-weight:bold; font-size:12px; color:#334155; text-transform:uppercase;\">\n                        \uD83D\uDCE6 Zwr\u00F3cone pozycje (").concat(items.length, "):\n                    </div>\n                    <table style=\"width:100%; font-size:12px; border-collapse:collapse;\">\n                        <thead>\n                            <tr style=\"background:#f8fafc; border-bottom:1px solid #cbd5e1; text-align:left; color:#64748b; font-size:11px;\">\n                                <th style=\"padding:8px 12px;\">Materia\u0142 / Sprz\u0119t</th>\n                                <th style=\"padding:8px 12px;\">Kategoria</th>\n                                <th style=\"padding:8px 12px; text-align:center;\">Ilo\u015B\u0107</th>\n                                <th style=\"padding:8px 12px;\">Stan / Regu\u0142y</th>\n                            </tr>\n                        </thead>\n                        <tbody>\n                            ").concat(rowsHtml, "\n                        </tbody>\n                    </table>\n                </div>\n\n                ").concat(photosHtml, "\n                ").concat(transcriptHtml, "\n\n                <div style=\"text-align:center; margin-top:20px; font-size:11px; color:#94a3b8;\">\n                    Wiadomo\u015B\u0107 wygenerowana automatycznie przez <b>PESAM System AI (Modu\u0142 Placu)</b>.<br/>\n                    Aby anulowa\u0107 alerty przy testach, u\u017Cyj skonfigurowanego kodu zabezpieczaj\u0105cego.\n                </div>\n            </div>\n        ");
                    return [4 /*yield*/, transporter.sendMail({
                            from: "\"PESAM System AI - Plac\" <".concat(process.env.EMAIL_USER, ">"),
                            to: recipients.join(', '),
                            subject: subject,
                            html: htmlContent,
                        })];
                case 3:
                    _g.sent();
                    console.log("[AlertEmail] Wys\u0142ano powiadomienie o zwrocie bez protoko\u0142u (".concat(protocolId, ") do: ").concat(recipients.join(', ')));
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            bypassed: false,
                            message: "Wys\u0142ano alert e-mail do ".concat(recipients.length, " odbiorc\u00F3w.")
                        })];
                case 4:
                    error_1 = _g.sent();
                    console.error("Błąd wysyłania alert-email:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: false,
                            error: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || "Internal server error"
                        }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
