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
// src/app/api/claims-email/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, type, claimId, inventoryName, inventoryNumber, siteName, managerName, managerUid, reportText, settingsSnap, settings, dyrektorEmail, szefEmail, managerEmail, userSnap, userData, transporter, senderString, subject, recipients, htmlContent, finalRecipients, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 7, , 8]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _a.sent();
                    type = body.type, claimId = body.claimId, inventoryName = body.inventoryName, inventoryNumber = body.inventoryNumber, siteName = body.siteName, managerName = body.managerName, managerUid = body.managerUid, reportText = body.reportText;
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 2:
                    settingsSnap = _a.sent();
                    if (!settingsSnap.exists)
                        throw new Error("Brak konfiguracji maili w Ustawieniach Systemu!");
                    settings = settingsSnap.data() || {};
                    dyrektorEmail = settings.clsDirectorEmail || "";
                    szefEmail = settings.clsBossEmail || "";
                    if (!dyrektorEmail || !szefEmail) {
                        throw new Error("Adresy e-mail Dyrektora lub Szefa nie są uzupełnione w Ustawieniach!");
                    }
                    managerEmail = "";
                    if (!managerUid) return [3 /*break*/, 4];
                    return [4 /*yield*/, admin_1.adminDb.collection("users").doc(managerUid).get()];
                case 3:
                    userSnap = _a.sent();
                    if (userSnap.exists) {
                        userData = userSnap.data() || {};
                        managerEmail = userData.email || "";
                    }
                    _a.label = 4;
                case 4:
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    senderString = "\"Panel Analizy Szk\u00F3d CLS\" <".concat(process.env.EMAIL_USER, ">");
                    subject = "";
                    recipients = [];
                    htmlContent = "";
                    switch (type) {
                        case "NEW_CLAIM":
                            subject = "\uD83D\uDCCB [NOWE ZG\u0141OSZENIE] Zarejestrowano zg\u0142oszenie szkody CLS \u00B7 ".concat(claimId);
                            recipients = [dyrektorEmail, szefEmail];
                            if (managerEmail)
                                recipients.push(managerEmail);
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#2563eb;color:#fff;padding:15px;border-radius:8px;text-align:center\">\n                            <h2 style=\"margin:0;font-size:18px;text-transform:uppercase\">\uD83D\uDCCB Rejestracja Zg\u0142oszenia Szkody</h2>\n                        </div>\n                        <div style=\"background:#fff;padding:20px;margin-top:15px;border-radius:8px\">\n                            <p style=\"font-size:14px;color:#334155\">Zg\u0142oszono uszkodzenie sprz\u0119tu na budowie <b>".concat(siteName, "</b>.</p>\n                            <table style=\"width:100%;font-size:13px;color:#475569;margin-bottom:15px\">\n                                <tr><td><b>ID Zg\u0142oszenia:</b></td><td>").concat(claimId, "</td></tr>\n                                <tr><td><b>Sprz\u0119t:</b></td><td>").concat(inventoryName, " (Nr: ").concat(inventoryNumber || 'brak', ")</td></tr>\n                                <tr><td><b>Kierownik odpowiedzialny:</b></td><td>").concat(managerName || 'Przypisany do budowy', "</td></tr>\n                            </table>\n                            <p style=\"font-size:13px;color:#2563eb;font-weight:bold\">\u2139\uFE0F Pro\u015Bba o wyja\u015Bnienie okoliczno\u015Bci: Prosimy o zalogowanie si\u0119 do Panelu CLS w ci\u0105gu 72 godzin i udzielenie wyja\u015Bnie\u0144 Asystentowi CLS AI.</p>\n                        </div>\n                    </div>");
                            break;
                        case "CLAIM_FINISHED":
                            subject = "\u2728 [WYJA\u015ANIENIA GOTOWE] Kierownik udzieli\u0142 informacji \u00B7 ".concat(claimId);
                            recipients = [dyrektorEmail, szefEmail];
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#8b5cf6;color:#fff;padding:15px;border-radius:8px;text-align:center\">\n                            <h2 style=\"margin:0;font-size:18px;text-transform:uppercase\">\u2728 Wyja\u015Bnienia Zgromadzone przez AI</h2>\n                        </div>\n                        <div style=\"background:#fff;padding:20px;margin-top:15px;border-radius:8px\">\n                            <p style=\"font-size:14px;color:#334155\">Kierownik <b>".concat(managerName, "</b> zako\u0144czy\u0142 rozmow\u0119 wyja\u015Bniaj\u0105c\u0105 z Asystentem CLS AI.</p>\n                            <div style=\"background:#faf5ff;border-left:4px solid #8b5cf6;padding:12px;margin:15px 0;border-radius:0 8px 8px 0;font-size:12px;color:#5b21b6\">\n                                <b>PODSUMOWANIE ANALIZY ASYSTENTA CLS AI:</b><br/><br/>\n                                <pre style=\"font-family:sans-serif;white-space:pre-wrap;margin:0\">").concat(reportText, "</pre>\n                            </div>\n                            <p style=\"font-size:13px;color:#1e40af;font-weight:bold\">\uD83D\uDC49 Dyrektor mo\u017Ce teraz zalogowa\u0107 si\u0119 do systemu i wprowadzi\u0107 propozycj\u0119 rozstrzygni\u0119cia.</p>\n                        </div>\n                    </div>");
                            break;
                        case "VERDICT_DYREKTOR":
                            subject = "\u23F3 [PROPOZYCJA ROZSTRZYGNI\u0118CIA] Dyrektor przygotowa\u0142 propozycj\u0119 \u00B7 ".concat(claimId);
                            recipients = [szefEmail];
                            if (managerEmail)
                                recipients.push(managerEmail);
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#f59e0b;color:#fff;padding:15px;border-radius:8px;text-align:center\">\n                            <h2 style=\"margin:0;font-size:18px;text-transform:uppercase\">\u23F3 Propozycja Rozstrzygni\u0119cia (Dyrektor)</h2>\n                        </div>\n                        <div style=\"background:#fff;padding:20px;margin-top:15px;border-radius:8px\">\n                            <p style=\"font-size:14px;color:#334155\">Dyrektor wprowadzi\u0142 proponowane rozstrzygni\u0119cie w sprawie <b>".concat(claimId, "</b>.</p>\n                            <p style=\"font-size:13px;color:#b45309;font-weight:bold\">\u26A0\uFE0F Uwaga dla Szefa: Masz 72 godziny na zatwierdzenie lub modyfikacj\u0119 tej propozycji. Po tym czasie propozycja Dyrektora zostanie zatwierdzona automatycznie.</p>\n                        </div>\n                    </div>");
                            break;
                        case "VERDICT_FINAL":
                            subject = "\u2705 [ROZSTRZYGNI\u0118CIE OSTATECZNE] Zg\u0142oszenie CLS zosta\u0142o zamkni\u0119te \u00B7 ".concat(claimId);
                            recipients = [dyrektorEmail, szefEmail];
                            if (managerEmail)
                                recipients.push(managerEmail);
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#1e293b;color:#fff;padding:15px;border-radius:8px;text-align:center\">\n                            <h2 style=\"margin:0;font-size:18px;text-transform:uppercase\">\u2705 OSTATECZNA DECYZJA ZARZ\u0104DU</h2>\n                        </div>\n                        <div style=\"background:#fff;padding:20px;margin-top:15px;border-radius:8px\">\n                            <p style=\"font-size:14px;color:#334155\">Zarz\u0105d podj\u0105\u0142 ostateczn\u0105 decyzj\u0119 w sprawie <b>".concat(claimId, "</b> (").concat(inventoryName, "). Zg\u0142oszenie zosta\u0142o zamkni\u0119te i zarchiwizowane.</p>\n                        </div>\n                    </div>");
                            break;
                        // --- NOWE SZABLONY DLA STRÓŻA TERMINÓW (CRONA) ---
                        case "REMINDER_1":
                            subject = "\u26A0\uFE0F [CLS przypomnienie I] Pro\u015Bba o wyja\u015Bnienie okoliczno\u015Bci \u00B7 ".concat(claimId);
                            if (managerEmail)
                                recipients = [managerEmail];
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#f59e0b;color:#fff;padding:12px;border-radius:8px;text-align:center\">\n                            <h4 style=\"margin:0;text-transform:uppercase\">\u26A0\uFE0F Przypomnienie I: Wyja\u015Bnienie okoliczno\u015Bci szkody</h4>\n                        </div>\n                        <p style=\"font-size:14px;color:#334155;margin-top:15px\">Przypominamy, \u017Ce min\u0119\u0142y ju\u017C <b>24 godziny</b> od rejestracji zg\u0142oszenia szkody sprz\u0119tu <b>".concat(inventoryName, "</b> z Twojej budowy.</p>\n                        <p style=\"font-size:13px;color:#334155\">Prosz\u0119 zalogowa\u0107 si\u0119 do systemu, wej\u015B\u0107 w zak\u0142adk\u0119 <b>Panel Analizy Szk\u00F3d (CLS)</b> i udzieli\u0107 wyja\u015Bnie\u0144 Asystentowi CLS AI.</p>\n                    </div>");
                            break;
                        case "REMINDER_2":
                            subject = "\uD83D\uDD25 [CLS PILNE przypomnienie II] Ostateczna pro\u015Bba o wyja\u015Bnienia \u00B7 ".concat(claimId);
                            if (managerEmail)
                                recipients = [managerEmail];
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#ea580c;color:#fff;padding:12px;border-radius:8px;text-align:center\">\n                            <h4 style=\"margin:0;text-transform:uppercase\">\uD83D\uDD25 Ostateczna pro\u015Bba o udzielenie wyja\u015Bnie\u0144</h4>\n                        </div>\n                        <p style=\"font-size:14px;color:#334155;margin-top:15px\"><b>Wa\u017Cne:</b> Min\u0119\u0142y ju\u017C <b>48 godzin</b>, a w systemie nadal brakuje Twojego stanowiska w sprawie zg\u0142oszenia <b>".concat(claimId, "</b>.</p>\n                        <p style=\"font-size:13px;color:#b45309;font-weight:bold\">Brak odpowiedzi w ci\u0105gu kolejnych 24 godzin zostanie uznany za brak ustosunkowania si\u0119 do zg\u0142oszenia. Sprawa trafi bezpo\u015Brednio do decyzji Zarz\u0105du bez Twoich wyja\u015Bnie\u0144, co mo\u017Ce skutkowa\u0107 podj\u0119ciem jednostronnej decyzji o podziale koszt\u00F3w (obci\u0105\u017Ceniem finansowym).</p>\n                    </div>");
                            break;
                        case "REFUSAL":
                            subject = "\uD83D\uDEA8 [CLS BRAK ODPOWIEDZI] Brak wyja\u015Bnie\u0144 kierownika budowy \u00B7 ".concat(claimId);
                            recipients = [dyrektorEmail, szefEmail];
                            htmlContent = "\n                    <div style=\"font-family:sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px;border-radius:12px;border:1px solid #e2e8f0\">\n                        <div style=\"background:#dc2626;color:#fff;padding:15px;border-radius:8px;text-align:center\">\n                            <h2 style=\"margin:0;font-size:18px;text-transform:uppercase\">\uD83D\uDEA8 Brak ustosunkowania si\u0119 do zg\u0142oszenia CLS</h2>\n                        </div>\n                        <div style=\"background:#fff;padding:20px;margin-top:15px;border-radius:8px\">\n                            <p style=\"font-size:14px;color:#334155\">Kierownik Budowy <b>".concat(managerName, "</b> nie udzieli\u0142 odpowiedzi w wyznaczonym terminie 72 godzin w sprawie <b>").concat(claimId, "</b>.</p>\n                            <p style=\"font-size:13px;color:#b91c1c;font-weight:bold\">Mo\u017Cliwo\u015B\u0107 edycji zg\u0142oszenia zosta\u0142a zamkni\u0119ta. Sprawa zosta\u0142a przekazana bezpo\u015Brednio do decyzji Zarz\u0105du bez wyja\u015Bnie\u0144 ze strony budowy.</p>\n                        </div>\n                    </div>");
                            break;
                    }
                    finalRecipients = recipients.filter(Boolean);
                    if (!(finalRecipients.length > 0)) return [3 /*break*/, 6];
                    return [4 /*yield*/, transporter.sendMail({
                            from: senderString,
                            to: finalRecipients.join(", "),
                            subject: subject,
                            html: htmlContent
                        })];
                case 5:
                    _a.sent();
                    _a.label = 6;
                case 6: return [2 /*return*/, server_1.NextResponse.json({ success: true, message: "Wys\u0142ano powiadomienie CLS typu: ".concat(type) })];
                case 7:
                    error_1 = _a.sent();
                    console.error("Błąd wysyłki e-mail CLS:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 8: return [2 /*return*/];
            }
        });
    });
}
