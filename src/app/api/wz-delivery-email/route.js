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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.POST = POST;
// src/app/api/wz-delivery-email/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, siteName, invoiceNumber, purchaseDate, notes, createdByName, assignedManagerUids, itemsList, managerEmails, managerNames, _i, assignedManagerUids_1, uid, userSnap, data, name_1, warehouseEmail, directorEmail, settingsSnap, s, warehouseUserEmails_1, usersSnap, recipientList, transporter, senderString, subject, managerNamesText, htmlContent, error_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 10, , 11]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _b.sent();
                    siteName = body.siteName, invoiceNumber = body.invoiceNumber, purchaseDate = body.purchaseDate, notes = body.notes, createdByName = body.createdByName, assignedManagerUids = body.assignedManagerUids;
                    itemsList = body.items && body.items.length > 0
                        ? body.items
                        : body.rawItemName ? [{
                                rawItemName: body.rawItemName,
                                type: body.type || "BULK",
                                quantity: body.quantity || 1,
                                unit: body.unit || "szt.",
                                purchasePrice: body.purchasePrice,
                                notes: body.notes
                            }] : [];
                    managerEmails = [];
                    managerNames = [];
                    if (!(assignedManagerUids && assignedManagerUids.length > 0)) return [3 /*break*/, 5];
                    _i = 0, assignedManagerUids_1 = assignedManagerUids;
                    _b.label = 2;
                case 2:
                    if (!(_i < assignedManagerUids_1.length)) return [3 /*break*/, 5];
                    uid = assignedManagerUids_1[_i];
                    return [4 /*yield*/, admin_1.adminDb.collection("users").doc(uid).get()];
                case 3:
                    userSnap = _b.sent();
                    if (userSnap.exists) {
                        data = userSnap.data() || {};
                        if (data.email)
                            managerEmails.push(data.email);
                        name_1 = "".concat(data.firstName || '', " ").concat(data.lastName || '').trim() || data.email;
                        managerNames.push(name_1);
                    }
                    _b.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5:
                    warehouseEmail = "";
                    directorEmail = "";
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 6:
                    settingsSnap = _b.sent();
                    if (settingsSnap.exists) {
                        s = settingsSnap.data() || {};
                        warehouseEmail = s.clsWarehouseEmail || s.warehouseEmail || "";
                        directorEmail = s.clsDirectorEmail || "";
                    }
                    warehouseUserEmails_1 = [];
                    if (!!warehouseEmail) return [3 /*break*/, 8];
                    return [4 /*yield*/, admin_1.adminDb.collection("users").get()];
                case 7:
                    usersSnap = _b.sent();
                    usersSnap.docs.forEach(function (d) {
                        var _a;
                        var u = d.data();
                        if (u.roleId === "magazynier" || ((_a = u.permissionOverrides) === null || _a === void 0 ? void 0 : _a.wzApproveDelivery)) {
                            if (u.email)
                                warehouseUserEmails_1.push(u.email);
                        }
                    });
                    _b.label = 8;
                case 8:
                    recipientList = Array.from(new Set(__spreadArray(__spreadArray(__spreadArray([], managerEmails, true), (warehouseEmail ? [warehouseEmail] : warehouseUserEmails_1), true), (directorEmail ? [directorEmail] : []), true))).filter(Boolean);
                    if (recipientList.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: true, message: "Brak zdefiniowanych e-maili odbiorców." })];
                    }
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    senderString = "\"PESAM System WZ\" <".concat(process.env.EMAIL_USER, ">");
                    subject = itemsList.length > 1
                        ? "\uD83D\uDE9A [NOWA DOSTAWA WZ] Wprowadzono WZ (".concat(itemsList.length, " pozycji) dla ").concat(siteName)
                        : "\uD83D\uDE9A [NOWA DOSTAWA WZ] Wprowadzono pozycj\u0119: ".concat(((_a = itemsList[0]) === null || _a === void 0 ? void 0 : _a.rawItemName) || 'Zakup WZ', " dla ").concat(siteName);
                    managerNamesText = managerNames.length > 0
                        ? managerNames.join(", ")
                        : "Wszyscy kierownicy budowy";
                    htmlContent = "\n            <div style=\"font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #f8fafc; padding: 24px; border-radius: 16px; border: 1px solid #e2e8f0;\">\n                <div style=\"background: #2563eb; color: #ffffff; padding: 20px; border-radius: 12px; text-align: center;\">\n                    <h2 style=\"margin: 0; font-size: 20px; text-transform: uppercase; tracking-spacing: 1px;\">\uD83D\uDE9A Nowy Zakup Bezpo\u015Bredni z WZ / Faktury</h2>\n                    <p style=\"margin: 6px 0 0 0; font-size: 13px; opacity: 0.9;\">Rejestracja pozycji dostarczonych bezpo\u015Brednio na budow\u0119 (".concat(itemsList.length, " poz.)</p>\n                </div>\n\n                <div style=\"background: #ffffff; padding: 24px; margin-top: 20px; border-radius: 12px; border: 1px solid #cbd5e1;\">\n                    <table style=\"width: 100%; font-size: 14px; color: #334155; border-collapse: collapse;\">\n                        <tr style=\"border-b: 1px solid #f1f5f9;\">\n                            <td style=\"padding: 10px 0; font-weight: bold; width: 40%;\">Budowa docelowa:</td>\n                            <td style=\"padding: 10px 0; color: #1e40af; font-weight: bold;\">").concat(siteName, "</td>\n                        </tr>\n                        <tr style=\"border-b: 1px solid #f1f5f9;\">\n                            <td style=\"padding: 10px 0; font-weight: bold;\">Kierownik / Kierownicy:</td>\n                            <td style=\"padding: 10px 0; color: #0f172a;\">").concat(managerNamesText, "</td>\n                        </tr>\n                        ").concat(invoiceNumber ? "\n                        <tr style=\"border-b: 1px solid #f1f5f9;\">\n                            <td style=\"padding: 10px 0; font-weight: bold;\">Nr dokumentu:</td>\n                            <td style=\"padding: 10px 0; font-family: monospace; font-weight: bold; color: #1d4ed8;\">".concat(invoiceNumber, "</td>\n                        </tr>") : '', "\n                        ").concat(purchaseDate ? "\n                        <tr style=\"border-b: 1px solid #f1f5f9;\">\n                            <td style=\"padding: 10px 0; font-weight: bold;\">Data dokumentu:</td>\n                            <td style=\"padding: 10px 0;\">".concat(purchaseDate, "</td>\n                        </tr>") : '', "\n                        <tr style=\"border-b: 1px solid #f1f5f9;\">\n                            <td style=\"padding: 10px 0; font-weight: bold;\">Wprowadzone przez:</td>\n                            <td style=\"padding: 10px 0; color: #475569;\">").concat(createdByName, "</td>\n                        </tr>\n                    </table>\n\n                    <div style=\"margin-top: 20px;\">\n                        <h3 style=\"margin: 0 0 10px 0; font-size: 13px; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px;\">\uD83D\uDCE6 Lista Pozycji z Dokumentu WZ (").concat(itemsList.length, "):</h3>\n                        <table style=\"width: 100%; font-size: 13px; color: #334155; border-collapse: collapse; background: #f8fafc; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;\">\n                            <thead>\n                                <tr style=\"background: #cbd5e1; text-align: left; font-size: 11px; text-transform: uppercase; color: #334155;\">\n                                    <th style=\"padding: 8px 10px;\">#</th>\n                                    <th style=\"padding: 8px 10px;\">Pozycja z WZ</th>\n                                    <th style=\"padding: 8px 10px;\">Typ</th>\n                                    <th style=\"padding: 8px 10px; text-align: center;\">Ilo\u015B\u0107</th>\n                                    <th style=\"padding: 8px 10px; text-align: right;\">Cena netto</th>\n                                </tr>\n                            </thead>\n                            <tbody>\n                                ").concat(itemsList.map(function (it, idx) { return "\n                                    <tr style=\"border-b: 1px solid #e2e8f0;\">\n                                        <td style=\"padding: 8px 10px; font-weight: bold; color: #64748b;\">".concat(idx + 1, "</td>\n                                        <td style=\"padding: 8px 10px; font-weight: bold; color: #0f172a;\">\n                                            ").concat(it.rawItemName, "\n                                            ").concat(it.notes ? "<div style=\"font-size: 11px; color: #64748b; font-weight: normal;\">\uD83D\uDCAC ".concat(it.notes, "</div>") : '', "\n                                        </td>\n                                        <td style=\"padding: 8px 10px; font-size: 11px;\">\n                                            ").concat(it.type === 'UNIQUE' ? '<span style="color: #b45309; font-weight: bold;">⚡ UNIQUE</span>' : '<span style="color: #1d4ed8; font-weight: bold;">⚖️ BULK</span>', "\n                                        </td>\n                                        <td style=\"padding: 8px 10px; text-align: center; font-weight: bold; color: #166534;\">").concat(it.quantity, " ").concat(it.unit, "</td>\n                                        <td style=\"padding: 8px 10px; text-align: right; font-family: monospace;\">").concat(it.purchasePrice ? "".concat(it.purchasePrice.toFixed(2), " PLN") : '-', "</td>\n                                    </tr>\n                                "); }).join(''), "\n                            </tbody>\n                        </table>\n                    </div>\n\n                    ").concat(notes ? "\n                    <div style=\"background: #f1f5f9; padding: 14px; border-radius: 8px; margin-top: 16px; font-size: 13px; color: #334155;\">\n                        <b>Uwagi og\u00F3lne:</b><br/>\n                        ".concat(notes, "\n                    </div>") : '', "\n\n                    <div style=\"margin-top: 24px; padding: 16px; background: #eff6ff; border-radius: 10px; border-left: 4px solid #2563eb;\">\n                        <p style=\"margin: 0; font-size: 13px; color: #1e40af; font-weight: bold;\">\n                            \uD83D\uDC49 Informacja dla Magazyniera:\n                        </p>\n                        <p style=\"margin: 4px 0 0 0; font-size: 12px; color: #1e3a8a;\">\n                            Pozycje trafi\u0142y do kolejki oczekuj\u0105cej WZ. Zaloguj si\u0119 do panelu <b>\u201EDodaj do stanu budowy z WZ\u201D</b>, aby przypisa\u0107 je do kartoteki inwentarzowej budowy.\n                        </p>\n                    </div>\n                </div>\n            </div>\n        ");
                    return [4 /*yield*/, transporter.sendMail({
                            from: senderString,
                            to: recipientList.join(", "),
                            subject: subject,
                            html: htmlContent
                        })];
                case 9:
                    _b.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, recipients: recipientList })];
                case 10:
                    error_1 = _b.sent();
                    console.error("Błąd wysyłki e-mail WZ:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 11: return [2 /*return*/];
            }
        });
    });
}
