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
// src/app/api/orders/route.ts
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var nodemailer_1 = require("nodemailer");
var pdf_lib_1 = require("pdf-lib");
var fontkit_1 = require("@pdf-lib/fontkit");
// ─── HELPER: zamiana polskich znaków na ASCII (fallback) ─────────────────────
function toAscii(text) {
    return text
        .replace(/ą/g, 'a').replace(/Ą/g, 'A')
        .replace(/ć/g, 'c').replace(/Ć/g, 'C')
        .replace(/ę/g, 'e').replace(/Ę/g, 'E')
        .replace(/ł/g, 'l').replace(/Ł/g, 'L')
        .replace(/ń/g, 'n').replace(/Ń/g, 'N')
        .replace(/ó/g, 'o').replace(/Ó/g, 'O')
        .replace(/ś/g, 's').replace(/Ś/g, 'S')
        .replace(/ź/g, 'z').replace(/Ź/g, 'Z')
        .replace(/ż/g, 'z').replace(/Ż/g, 'Z');
}
// ─── GENERATOR PDF ────────────────────────────────────────────────────────────
function generateOrderPdf(payload) {
    return __awaiter(this, void 0, void 0, function () {
        var orderId, siteName, user, sections, notes, now, dateStr, timeStr, pdfDoc, _a, fontBytes, fontBoldBytes, fontRegular, fontBold, page, _b, width, height, colorBlue, colorSlate, colorLight, colorDark, colorMuted, colorOrange, margin, y, orderLabel, orderLabelWidth, dateLabel, dateLabelWidth, infoBoxH, col1x, col2x, iy, drawInfoRow, TABLE_LEFT, TABLE_WIDTH, COL_LP, COL_INV, COL_QTY, COL_NAME, ROW_H, HEADER_H, drawSectionHeader, drawTableHeader, wrapText, drawTableRow, drawColumnLines, sectionStartY, sectionStartY, sectionStartY, notesLines, notesH, lineY_1, signY, signW, drawSignBox, pageNum, pageNumW;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    orderId = payload.orderId, siteName = payload.siteName, user = payload.user, sections = payload.sections, notes = payload.notes;
                    now = new Date();
                    dateStr = now.toLocaleDateString('pl-PL', {
                        timeZone: 'Europe/Warsaw',
                        year: 'numeric', month: 'long', day: 'numeric',
                    });
                    timeStr = now.toLocaleTimeString('pl-PL', {
                        timeZone: 'Europe/Warsaw',
                        hour: '2-digit', minute: '2-digit',
                    });
                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                case 1:
                    pdfDoc = _c.sent();
                    pdfDoc.registerFontkit(fontkit_1.default);
                    return [4 /*yield*/, Promise.all([
                            fetch('https://fonts.gstatic.com/s/roboto/v32/KFOmCnqEu92Fr1Me5WZLCzYlKw.ttf').then(function (r) { return r.arrayBuffer(); }),
                            fetch('https://fonts.gstatic.com/s/roboto/v32/KFOlCnqEu92Fr1MmWUlvAx05IsDqlA.ttf').then(function (r) { return r.arrayBuffer(); }),
                        ])];
                case 2:
                    _a = _c.sent(), fontBytes = _a[0], fontBoldBytes = _a[1];
                    return [4 /*yield*/, pdfDoc.embedFont(fontBytes)];
                case 3:
                    fontRegular = _c.sent();
                    return [4 /*yield*/, pdfDoc.embedFont(fontBoldBytes)];
                case 4:
                    fontBold = _c.sent();
                    page = pdfDoc.addPage([595, 842]);
                    _b = page.getSize(), width = _b.width, height = _b.height;
                    colorBlue = (0, pdf_lib_1.rgb)(0.145, 0.388, 0.922);
                    colorSlate = (0, pdf_lib_1.rgb)(0.243, 0.298, 0.369);
                    colorLight = (0, pdf_lib_1.rgb)(0.949, 0.953, 0.961);
                    colorDark = (0, pdf_lib_1.rgb)(0.118, 0.145, 0.18);
                    colorMuted = (0, pdf_lib_1.rgb)(0.561, 0.612, 0.659);
                    colorOrange = (0, pdf_lib_1.rgb)(0.851, 0.533, 0.098);
                    margin = 48;
                    y = height - margin;
                    // ── Nagłówek (pasek niebieski) ──────────────────────────────────────────
                    page.drawRectangle({ x: 0, y: height - 80, width: width, height: 80, color: colorBlue });
                    page.drawText('PESAM', {
                        x: margin, y: height - 48,
                        size: 26, font: fontBold, color: (0, pdf_lib_1.rgb)(1, 1, 1),
                    });
                    page.drawText('System Zarzadzania Magazynem', {
                        x: margin, y: height - 68,
                        size: 9, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.8, 0.88, 1),
                    });
                    orderLabel = "Nr: ".concat(orderId);
                    orderLabelWidth = fontBold.widthOfTextAtSize(orderLabel, 10);
                    page.drawText(orderLabel, {
                        x: width - margin - orderLabelWidth,
                        y: height - 42,
                        size: 10, font: fontBold, color: (0, pdf_lib_1.rgb)(1, 1, 1),
                    });
                    dateLabel = "".concat(dateStr, "  ").concat(timeStr);
                    dateLabelWidth = fontRegular.widthOfTextAtSize(dateLabel, 8);
                    page.drawText(dateLabel, {
                        x: width - margin - dateLabelWidth,
                        y: height - 58,
                        size: 8, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.8, 0.88, 1),
                    });
                    y = height - 100;
                    // ── Tytuł dokumentu ─────────────────────────────────────────────────────
                    page.drawText('DOKUMENT ZAMOWIENIA', {
                        x: margin,
                        y: y,
                        size: 16, font: fontBold, color: colorDark,
                    });
                    y -= 28;
                    infoBoxH = 68;
                    page.drawRectangle({ x: margin, y: y - infoBoxH, width: width - 2 * margin, height: infoBoxH, color: colorLight });
                    col1x = margin + 16;
                    col2x = margin + (width - 2 * margin) / 2 + 8;
                    iy = y - 20;
                    drawInfoRow = function (label, value, cx, cy) {
                        page.drawText(label, { x: cx, y: cy, size: 7.5, font: fontRegular, color: colorMuted });
                        page.drawText(toAscii(value || '—'), { x: cx, y: cy - 13, size: 9.5, font: fontBold, color: colorDark });
                    };
                    drawInfoRow('Zamawiajacy:', "".concat(user.firstName, " ").concat(user.lastName), col1x, iy);
                    drawInfoRow('Budowa docelowa:', siteName, col2x, iy);
                    iy -= 32;
                    drawInfoRow('Data zlozenia:', "".concat(dateStr, ", godz. ").concat(timeStr), col1x, iy);
                    drawInfoRow('Nr zamowienia:', orderId, col2x, iy);
                    y -= infoBoxH + 18;
                    TABLE_LEFT = margin;
                    TABLE_WIDTH = width - 2 * margin;
                    COL_LP = 28;
                    COL_INV = 70;
                    COL_QTY = 46;
                    COL_NAME = TABLE_WIDTH - COL_LP - COL_INV - COL_QTY;
                    ROW_H = 20;
                    HEADER_H = 22;
                    drawSectionHeader = function (title, color) {
                        page.drawRectangle({ x: TABLE_LEFT, y: y - 22, width: TABLE_WIDTH, height: 22, color: color });
                        page.drawText(toAscii(title), {
                            x: TABLE_LEFT + 10, y: y - 15,
                            size: 9, font: fontBold, color: (0, pdf_lib_1.rgb)(1, 1, 1),
                        });
                        y -= 22;
                    };
                    drawTableHeader = function () {
                        page.drawRectangle({ x: TABLE_LEFT, y: y - HEADER_H, width: TABLE_WIDTH, height: HEADER_H, color: colorSlate });
                        var headers = [
                            { text: 'Lp.', x: TABLE_LEFT + 6 },
                            { text: 'Nazwa przedmiotu', x: TABLE_LEFT + COL_LP + 6 },
                            { text: 'Nr Mag.', x: TABLE_LEFT + COL_LP + COL_NAME + 6 },
                            { text: 'Ilosc', x: TABLE_LEFT + COL_LP + COL_NAME + COL_INV + 4 },
                        ];
                        headers.forEach(function (h) {
                            page.drawText(h.text, { x: h.x, y: y - 15, size: 7.5, font: fontBold, color: (0, pdf_lib_1.rgb)(1, 1, 1) });
                        });
                        y -= HEADER_H;
                    };
                    wrapText = function (text, font, fontSize, maxWidth) {
                        if (!text || !text.trim())
                            return ['—'];
                        var getWidth = function (str) {
                            try {
                                return font.widthOfTextAtSize(str, fontSize);
                            }
                            catch (_) {
                                return font.widthOfTextAtSize(toAscii(str), fontSize);
                            }
                        };
                        var paragraphs = text.split('\n');
                        var lines = [];
                        for (var _i = 0, paragraphs_1 = paragraphs; _i < paragraphs_1.length; _i++) {
                            var paragraph = paragraphs_1[_i];
                            if (!paragraph.trim())
                                continue;
                            var words = paragraph.trim().split(/\s+/);
                            var currentLine = '';
                            for (var _a = 0, words_1 = words; _a < words_1.length; _a++) {
                                var word = words_1[_a];
                                if (getWidth(word) > maxWidth) {
                                    if (currentLine) {
                                        lines.push(currentLine);
                                        currentLine = '';
                                    }
                                    var subWord = '';
                                    for (var _b = 0, word_1 = word; _b < word_1.length; _b++) {
                                        var char = word_1[_b];
                                        if (getWidth(subWord + char) > maxWidth) {
                                            if (subWord)
                                                lines.push(subWord);
                                            subWord = char;
                                        }
                                        else {
                                            subWord += char;
                                        }
                                    }
                                    if (subWord) {
                                        currentLine = subWord;
                                    }
                                }
                                else {
                                    var testLine = currentLine ? "".concat(currentLine, " ").concat(word) : word;
                                    if (getWidth(testLine) > maxWidth) {
                                        if (currentLine)
                                            lines.push(currentLine);
                                        currentLine = word;
                                    }
                                    else {
                                        currentLine = testLine;
                                    }
                                }
                            }
                            if (currentLine) {
                                lines.push(currentLine);
                            }
                        }
                        return lines.length > 0 ? lines : ['—'];
                    };
                    drawTableRow = function (lp, item, shade) {
                        var nameLines = wrapText(item.name, fontRegular, 8, COL_NAME - 12);
                        var lineH = 11;
                        var dynamicRowH = Math.max(22, nameLines.length * lineH + 8);
                        if (shade) {
                            page.drawRectangle({ x: TABLE_LEFT, y: y - dynamicRowH, width: TABLE_WIDTH, height: dynamicRowH, color: (0, pdf_lib_1.rgb)(0.972, 0.976, 0.984) });
                        }
                        page.drawRectangle({ x: TABLE_LEFT, y: y - dynamicRowH, width: TABLE_WIDTH, height: dynamicRowH, borderColor: (0, pdf_lib_1.rgb)(0.88, 0.90, 0.92), borderWidth: 0.5 });
                        // Lp.
                        page.drawText("".concat(lp, "."), { x: TABLE_LEFT + 6, y: y - 14, size: 8, font: fontRegular, color: colorSlate });
                        // Nazwa przedmiotu (wielowierszowa, zawijana bez wychodzenia poza kolumnę)
                        nameLines.forEach(function (lineText, idx) {
                            var safeText = lineText;
                            try {
                                fontRegular.widthOfTextAtSize(safeText, 8);
                            }
                            catch (_) {
                                safeText = toAscii(safeText);
                            }
                            page.drawText(safeText, { x: TABLE_LEFT + COL_LP + 6, y: y - 14 - (idx * lineH), size: 8, font: fontRegular, color: colorDark });
                        });
                        // Nr Mag.
                        page.drawText(item.inventoryNumber || '—', { x: TABLE_LEFT + COL_LP + COL_NAME + 6, y: y - 14, size: 8, font: fontRegular, color: colorSlate });
                        // Ilość
                        page.drawText("".concat(item.quantity, " szt."), { x: TABLE_LEFT + COL_LP + COL_NAME + COL_INV + 4, y: y - 14, size: 8, font: fontBold, color: colorDark });
                        y -= dynamicRowH;
                    };
                    drawColumnLines = function (startY, endY) {
                        [COL_LP, COL_LP + COL_NAME, COL_LP + COL_NAME + COL_INV].forEach(function (cx) {
                            page.drawLine({
                                start: { x: TABLE_LEFT + cx, y: startY },
                                end: { x: TABLE_LEFT + cx, y: endY },
                                thickness: 0.5, color: (0, pdf_lib_1.rgb)(0.82, 0.85, 0.88),
                            });
                        });
                        page.drawRectangle({ x: TABLE_LEFT, y: endY, width: TABLE_WIDTH, height: startY - endY, borderColor: (0, pdf_lib_1.rgb)(0.75, 0.78, 0.82), borderWidth: 0.8 });
                    };
                    // ── SEKCJA: NARZĘDZIA ────────────────────────────────────────────────────
                    if (sections.narzedzia.length > 0) {
                        drawSectionHeader('NARZEDZIA I SPRZET', colorBlue);
                        sectionStartY = y;
                        drawTableHeader();
                        sections.narzedzia.forEach(function (item, i) { return drawTableRow(i + 1, item, i % 2 === 1); });
                        drawColumnLines(sectionStartY, y);
                        y -= 14;
                    }
                    // ── SEKCJA: RUSZTOWANIA ──────────────────────────────────────────────────
                    if (sections.rusztowania.length > 0) {
                        drawSectionHeader('RUSZTOWANIA', colorSlate);
                        sectionStartY = y;
                        drawTableHeader();
                        sections.rusztowania.forEach(function (item, i) { return drawTableRow(i + 1, item, i % 2 === 1); });
                        drawColumnLines(sectionStartY, y);
                        y -= 14;
                    }
                    // ── SEKCJA: MATERIAŁY DODATKOWE ──────────────────────────────────────────
                    if (sections.materialyDodatkowe.length > 0) {
                        drawSectionHeader('MATERIALY DODATKOWE', colorOrange);
                        sectionStartY = y;
                        drawTableHeader();
                        sections.materialyDodatkowe.forEach(function (item, i) { return drawTableRow(i + 1, item, i % 2 === 1); });
                        drawColumnLines(sectionStartY, y);
                        y -= 14;
                    }
                    // ── Uwagi ────────────────────────────────────────────────────────────────
                    if (notes === null || notes === void 0 ? void 0 : notes.trim()) {
                        notesLines = wrapText(notes.trim(), fontRegular, 8.5, TABLE_WIDTH - 24);
                        notesH = Math.max(46, notesLines.length * 12 + 20);
                        page.drawRectangle({ x: TABLE_LEFT, y: y - notesH, width: TABLE_WIDTH, height: notesH, color: (0, pdf_lib_1.rgb)(1, 0.98, 0.93), borderColor: (0, pdf_lib_1.rgb)(0.95, 0.88, 0.75), borderWidth: 0.8 });
                        page.drawRectangle({ x: TABLE_LEFT, y: y - notesH, width: 4, height: notesH, color: colorOrange });
                        page.drawText('UWAGI DO ZAMÓWIENIA:', { x: TABLE_LEFT + 12, y: y - 14, size: 7.5, font: fontBold, color: colorOrange });
                        lineY_1 = y - 26;
                        notesLines.forEach(function (lineText) {
                            var safeText = lineText;
                            try {
                                fontRegular.widthOfTextAtSize(safeText, 8.5);
                            }
                            catch (_) {
                                safeText = toAscii(safeText);
                            }
                            page.drawText(safeText, { x: TABLE_LEFT + 12, y: lineY_1, size: 8.5, font: fontRegular, color: colorDark });
                            lineY_1 -= 12;
                        });
                        y -= notesH + 16;
                    }
                    signY = Math.min(y - 30, 160);
                    signW = (TABLE_WIDTH - 24) / 2;
                    drawSignBox = function (label, name, sx) {
                        page.drawLine({ start: { x: sx, y: signY }, end: { x: sx + signW, y: signY }, thickness: 0.8, color: colorSlate });
                        page.drawText(label, { x: sx, y: signY - 12, size: 7.5, font: fontRegular, color: colorMuted });
                        page.drawText(toAscii(name), { x: sx, y: signY - 24, size: 8.5, font: fontBold, color: colorDark });
                    };
                    drawSignBox('Zamowil:', "".concat(user.firstName, " ").concat(user.lastName), TABLE_LEFT);
                    drawSignBox('Potwierdzil (Magazyn):', '...................................', TABLE_LEFT + signW + 24);
                    // ── Stopka ───────────────────────────────────────────────────────────────
                    page.drawRectangle({ x: 0, y: 0, width: width, height: 28, color: colorLight });
                    page.drawText('Wygenerowano automatycznie przez System PESAM  •  Dokument nie wymaga podpisu elektronicznego', {
                        x: margin, y: 10, size: 6.5, font: fontRegular, color: colorMuted,
                    });
                    pageNum = "Str. 1";
                    pageNumW = fontRegular.widthOfTextAtSize(pageNum, 6.5);
                    page.drawText(pageNum, { x: width - margin - pageNumW, y: 10, size: 6.5, font: fontRegular, color: colorMuted });
                    return [2 /*return*/, pdfDoc.save()];
            }
        });
    });
}
// ─── HANDLER POST ─────────────────────────────────────────────────────────────
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, orderId_1, siteId, siteName_1, user_1, cart, notes_1, sections, recipients, settingsSnap, settingsData, dbRecipients, dbErr_1, orderRef, _1, pdfBytes, pdfBase64, transporter, totalItems_1, sectionsSummary_1, allItemsHtml_1, emailHtml, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 15, , 16]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _a.sent();
                    orderId_1 = body.orderId, siteId = body.siteId, siteName_1 = body.siteName, user_1 = body.user, cart = body.cart, notes_1 = body.notes, sections = body.sections;
                    recipients = process.env.EMAIL_WAREHOUSE || "";
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 3:
                    settingsSnap = _a.sent();
                    if (settingsSnap.exists) {
                        settingsData = settingsSnap.data();
                        dbRecipients = (settingsData === null || settingsData === void 0 ? void 0 : settingsData.orderEmailRecipients) || [];
                        if (dbRecipients.length > 0) {
                            recipients = dbRecipients.join(", ");
                        }
                    }
                    return [3 /*break*/, 5];
                case 4:
                    dbErr_1 = _a.sent();
                    console.error("Błąd pobierania dynamicznych maili z Firestore:", dbErr_1);
                    return [3 /*break*/, 5];
                case 5:
                    orderRef = admin_1.adminDb.collection('orders').doc(orderId_1);
                    return [4 /*yield*/, orderRef.set({
                            orderId: orderId_1,
                            siteId: siteId,
                            siteName: siteName_1,
                            orderedBy: user_1.uid,
                            orderedByName: "".concat(user_1.firstName, " ").concat(user_1.lastName),
                            status: 'NOWE',
                            notes: notes_1 || '',
                            createdAt: new Date().toISOString(),
                            items: cart,
                        })];
                case 6:
                    _a.sent();
                    _a.label = 7;
                case 7:
                    _a.trys.push([7, 9, , 10]);
                    return [4 /*yield*/, admin_1.adminDb.collection('cartDrafts').doc(user_1.uid).delete()];
                case 8:
                    _a.sent();
                    return [3 /*break*/, 10];
                case 9:
                    _1 = _a.sent();
                    return [3 /*break*/, 10];
                case 10: return [4 /*yield*/, generateOrderPdf(body)];
                case 11:
                    pdfBytes = _a.sent();
                    pdfBase64 = Buffer.from(pdfBytes).toString('base64');
                    transporter = nodemailer_1.default.createTransport({
                        service: 'gmail',
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS,
                        },
                    });
                    totalItems_1 = cart.length;
                    sectionsSummary_1 = [
                        sections.narzedzia.length ? "".concat(sections.narzedzia.length, " narz\u0119dzi/a") : '',
                        sections.rusztowania.length ? "".concat(sections.rusztowania.length, " pozycji rusztowa\u0144") : '',
                        sections.materialyDodatkowe.length ? "".concat(sections.materialyDodatkowe.length, " mat. dodatkowych") : '',
                    ].filter(Boolean).join(' · ');
                    allItemsHtml_1 = cart.map(function (item, i) { return "\n            <tr style=\"background:".concat(i % 2 === 0 ? '#fff' : '#f8fafc', "\">\n                <td style=\"padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px\">").concat(i + 1, "</td>\n                <td style=\"padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;font-size:12px;white-space:pre-wrap;word-break:break-word\">").concat(item.name, "</td>\n                <td style=\"padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#3b82f6;font-family:monospace;font-size:11px\">").concat(item.inventoryNumber || '—', "</td>\n                <td style=\"padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;font-size:12px\">").concat(item.quantity, "</td>\n                <td style=\"padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:10px;color:#94a3b8\">").concat(item.section, "</td>\n            </tr>\n        "); }).join('');
                    emailHtml = function (recipientLabel) { return "\n        <div style=\"font-family:'Segoe UI',Arial,sans-serif;max-width:680px;margin:0 auto;background:#f1f5f9\">\n            <div style=\"background:#2563eb;padding:28px 36px;border-radius:12px 12px 0 0\">\n                <h1 style=\"color:#fff;margin:0;font-size:22px;font-weight:900;letter-spacing:-0.5px\">PESAM</h1>\n                <p style=\"color:#bfdbfe;margin:4px 0 0;font-size:12px\">System Zarz\u0105dzania Magazynem</p>\n            </div>\n            <div style=\"background:#fff;padding:28px 36px\">\n                <div style=\"display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;padding-bottom:20px;border-bottom:2px solid #e2e8f0\">\n                    <div>\n                        <h2 style=\"margin:0 0 4px;color:#1e293b;font-size:18px\">\uD83D\uDCE6 Nowe zam\u00F3wienie</h2>\n                        <p style=\"margin:0;color:#64748b;font-size:13px\">".concat(recipientLabel, "</p>\n                    </div>\n                    <div style=\"background:#eff6ff;padding:10px 16px;border-radius:8px;text-align:right\">\n                        <p style=\"margin:0;font-size:10px;color:#3b82f6;font-weight:700;text-transform:uppercase\">Nr zam\u00F3wienia</p>\n                        <p style=\"margin:4px 0 0;font-size:15px;font-weight:900;color:#1e40af\">").concat(orderId_1, "</p>\n                    </div>\n                </div>\n                <table style=\"width:100%;border-collapse:collapse;margin-bottom:20px\">\n                    <tr>\n                        <td style=\"padding:8px 0;width:50%\">\n                            <p style=\"margin:0;font-size:10px;color:#94a3b8;text-transform:uppercase;font-weight:700\">Zamawiaj\u0105cy</p>\n                            <p style=\"margin:4px 0 0;font-size:14px;font-weight:700;color:#1e293b\">").concat(user_1.firstName, " ").concat(user_1.lastName, "</p>\n                        </td>\n                        <td style=\"padding:8px 0\">\n                            <p style=\"margin:0;font-size:10px;color:#94a3b8;text-transform:uppercase;font-weight:700\">Budowa docelowa</p>\n                            <p style=\"margin:4px 0 0;font-size:14px;font-weight:700;color:#1e293b\">").concat(siteName_1, "</p>\n                        </td>\n                    </tr>\n                    <tr>\n                        <td style=\"padding:8px 0\" colspan=\"2\">\n                            <p style=\"margin:0;font-size:10px;color:#94a3b8;text-transform:uppercase;font-weight:700\">Pozycje</p>\n                            <p style=\"margin:4px 0 0;font-size:13px;color:#475569\">").concat(totalItems_1, " pozycji \u0142\u0105cznie: ").concat(sectionsSummary_1, "</p>\n                        </td>\n                    </tr>\n                </table>\n                ").concat(notes_1 ? "<div style=\"background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin-bottom:20px\"><p style=\"margin:0 0 4px;font-size:10px;font-weight:700;color:#d97706;text-transform:uppercase\">Uwagi</p><p style=\"margin:0;font-size:13px;color:#92400e\">".concat(notes_1, "</p></div>") : '', "\n                <table style=\"width:100%;border-collapse:collapse;border-radius:8px;overflow:hidden\">\n                    <thead>\n                        <tr style=\"background:#1e293b\">\n                            <th style=\"padding:10px 12px;color:#fff;text-align:left;font-size:11px;font-weight:700\">Lp.</th>\n                            <th style=\"padding:10px 12px;color:#fff;text-align:left;font-size:11px;font-weight:700\">Nazwa</th>\n                            <th style=\"padding:10px 12px;color:#fff;text-align:left;font-size:11px;font-weight:700\">Nr Mag.</th>\n                            <th style=\"padding:10px 12px;color:#fff;text-align:center;font-size:11px;font-weight:700\">Ilo\u015B\u0107</th>\n                            <th style=\"padding:10px 12px;color:#fff;text-align:left;font-size:11px;font-weight:700\">Sekcja</th>\n                        </tr>\n                    </thead>\n                    <tbody>").concat(allItemsHtml_1, "</tbody>\n                </table>\n            </div>\n            <div style=\"background:#f8fafc;padding:16px 36px;border-radius:0 0 12px 12px;text-align:center\">\n    <p style=\"margin:0;font-size:11px;color:#94a3b8\">Wiadomo\u015B\u0107 wygenerowana automatycznie przez system PESAM \u00B7 ").concat(new Date().toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' }), "</p>\n</div>\n        </div>"); };
                    // 6. Wysyłka do MAGAZYNU i BIURA (Dynamiczna lista odbiorców z bazy)
                    return [4 /*yield*/, transporter.sendMail({
                            from: "\"PESAM System\" <".concat(process.env.EMAIL_USER, ">"),
                            to: recipients, // <-- Dynamiczna lista z Firestore!
                            subject: "\uD83D\uDCE6 Nowe zam\u00F3wienie [".concat(siteName_1, "] \u00B7 ").concat(orderId_1),
                            html: emailHtml('Wiadomość do: Magazyn PESAM'),
                            attachments: [{
                                    filename: "zamowienie_".concat(orderId_1, ".pdf"),
                                    content: pdfBase64,
                                    encoding: 'base64',
                                    contentType: 'application/pdf',
                                }],
                        })];
                case 12:
                    // 6. Wysyłka do MAGAZYNU i BIURA (Dynamiczna lista odbiorców z bazy)
                    _a.sent();
                    if (!(user_1.email && user_1.email !== process.env.EMAIL_WAREHOUSE)) return [3 /*break*/, 14];
                    return [4 /*yield*/, transporter.sendMail({
                            from: "\"PESAM System\" <".concat(process.env.EMAIL_USER, ">"),
                            to: user_1.email,
                            subject: "\u2705 Twoje zam\u00F3wienie zosta\u0142o z\u0142o\u017Cone \u00B7 ".concat(orderId_1),
                            html: emailHtml("Kopia dla: ".concat(user_1.firstName, " ").concat(user_1.lastName)),
                            attachments: [{
                                    filename: "zamowienie_".concat(orderId_1, ".pdf"),
                                    content: pdfBase64,
                                    encoding: 'base64',
                                    contentType: 'application/pdf',
                                }],
                        })];
                case 13:
                    _a.sent();
                    _a.label = 14;
                case 14: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        message: 'Zamówienie zapisane, PDF wygenerowany i e-maile wysłane!',
                        orderId: orderId_1,
                    })];
                case 15:
                    error_1 = _a.sent();
                    console.error('Błąd API Orders:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 16: return [2 /*return*/];
            }
        });
    });
}
