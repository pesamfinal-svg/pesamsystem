"use strict";
// src/app/api/biuro/driver-note/route.ts
// Zapisuje i odczytuje meldunki kierowców (tekst lub nagranie audio z mikrofonu):
// - Rozpoznaje tryb: WZ_DELIVERY ("kupiłem na WZ") vs DIRECT_KSEF ("faktura na KSeF", bez WZ)
// - Wyciąga deklarowaną liczbę pozycji (suma kontrolna, np. "6 pozycji") oraz pozycje kotwiczące.
// Zapis do Firestore: `driver_wz_notes/{auto-id}` przez adminDb.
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
exports.DELETE = DELETE;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var firestore_1 = require("firebase-admin/firestore");
var site_expense_sync_1 = require("@/lib/biuro/site-expense-sync");
var item_embedding_service_1 = require("@/lib/biuro/normalization/item-embedding.service");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
exports.runtime = 'nodejs';
function GET() {
    return __awaiter(this, void 0, void 0, function () {
        var _a, snap, delSnap, existingWzKeys, _i, _b, d, sourceWzId, data, _c, _d, d, note, err_1;
        var _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, Promise.all([
                            admin_1.adminDb
                                .collection('driver_wz_notes')
                                .orderBy('created_at_iso', 'desc')
                                .limit(30)
                                .get(),
                            admin_1.adminDb
                                .collection('reconciled_deliveries')
                                .select('metadata.source_wz_id')
                                .get(),
                        ])];
                case 1:
                    _a = _g.sent(), snap = _a[0], delSnap = _a[1];
                    existingWzKeys = new Set();
                    for (_i = 0, _b = delSnap.docs; _i < _b.length; _i++) {
                        d = _b[_i];
                        existingWzKeys.add(d.id);
                        sourceWzId = (_f = (_e = d.data()) === null || _e === void 0 ? void 0 : _e.metadata) === null || _f === void 0 ? void 0 : _f.source_wz_id;
                        if (sourceWzId)
                            existingWzKeys.add(String(sourceWzId));
                    }
                    data = [];
                    for (_c = 0, _d = snap.docs; _c < _d.length; _c++) {
                        d = _d[_c];
                        note = d.data();
                        if (note.matched_document_type === 'WZ' &&
                            note.matched_document_no &&
                            !existingWzKeys.has(String(note.matched_document_no))) {
                            if (note.source === 'DRIVER_APP_PHOTO') {
                                // Osierocony meldunek po usuniętej WZ ze zdjęcia — nie pokazuj i posprzątaj w tle
                                d.ref.delete().catch(function () { });
                                continue;
                            }
                            note.matched_document_no = null;
                            note.matched_document_type = null;
                        }
                        data.push(__assign({ id: d.id }, note));
                    }
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, count: data.length, data: data })];
                case 2:
                    err_1 = _g.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, data: [], error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd odczytu meldunków kierowcy.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function DELETE(req) {
    return __awaiter(this, void 0, void 0, function () {
        var searchParams, id, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    searchParams = new URL(req.url).searchParams;
                    id = searchParams.get('id');
                    if (!id) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wymagany parametr: id' }, { status: 400 })];
                    }
                    return [4 /*yield*/, admin_1.adminDb.collection('driver_wz_notes').doc(id).delete()];
                case 1:
                    _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, message: "Usuni\u0119to meldunek (".concat(id, ").") })];
                case 2:
                    err_2 = _a.sent();
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Błąd usuwania meldunku.' }, { status: 500 })];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var contentType, wzRef, rawText, driverName, siteId, siteNameHint, explicitVendorHint, explicitVendorNipHint, explicitPurchaseMode, explicitEventDate, explicitDeclaredLineCount, preParsedItems, skipAi, explicitIsRepairExpense, explicitPurposeNote, audioBuffer, audioMime, formData, dlcRaw, preParsedRaw, arr, repairFlag, audioFile, _a, _b, body, eventDate, parsedItems, vendorHint, siteHint, transcript, aiMode, declaredLineCount, shouldCallGemini, parts, response, aiJson, finalText, finalMode, effectiveWzRef, noteEmbMap, _c, noteEmbedding, docRef, repairEval, _d, titleFromItems, expErr_1, error_1;
        var _e, _f, _g, _h;
        return __generator(this, function (_j) {
            switch (_j.label) {
                case 0:
                    _j.trys.push([0, 21, , 22]);
                    contentType = req.headers.get('content-type') || '';
                    wzRef = '';
                    rawText = '';
                    driverName = 'Kierowca';
                    siteId = null;
                    siteNameHint = null;
                    explicitVendorHint = null;
                    explicitVendorNipHint = null;
                    explicitPurchaseMode = '';
                    explicitEventDate = '';
                    explicitDeclaredLineCount = 0;
                    preParsedItems = null;
                    skipAi = false;
                    explicitIsRepairExpense = null;
                    explicitPurposeNote = null;
                    audioBuffer = null;
                    audioMime = 'audio/webm';
                    if (!contentType.includes('multipart/form-data')) return [3 /*break*/, 4];
                    return [4 /*yield*/, req.formData()];
                case 1:
                    formData = _j.sent();
                    wzRef = String(formData.get('wz_ref') || '').trim();
                    rawText = String(formData.get('raw_text') || '').trim();
                    driverName = String(formData.get('driver_name') || 'Kierowca').trim();
                    siteId = formData.get('site_id') || null;
                    siteNameHint = (formData.get('site_name') || '').trim() || null;
                    explicitVendorHint = (formData.get('vendor_hint') || '').trim() || null;
                    explicitVendorNipHint = (formData.get('vendor_nip_hint') || '').replace(/\D/g, '') || null;
                    explicitPurchaseMode = String(formData.get('purchase_mode') || '');
                    explicitEventDate = String(formData.get('event_date') || '').trim();
                    dlcRaw = formData.get('declared_line_count');
                    if (dlcRaw)
                        explicitDeclaredLineCount = parseInt(String(dlcRaw), 10) || 0;
                    preParsedRaw = formData.get('pre_parsed_items');
                    if (preParsedRaw) {
                        try {
                            arr = JSON.parse(preParsedRaw);
                            if (Array.isArray(arr))
                                preParsedItems = arr;
                        }
                        catch (_k) {
                            preParsedItems = null;
                        }
                    }
                    skipAi = formData.get('skip_ai') === 'true';
                    repairFlag = formData.get('is_repair_expense');
                    if (repairFlag === 'true')
                        explicitIsRepairExpense = true;
                    else if (repairFlag === 'false')
                        explicitIsRepairExpense = false;
                    explicitPurposeNote = (formData.get('purpose_note') || '').trim() || null;
                    audioFile = formData.get('audio');
                    if (!(audioFile && audioFile.size > 0)) return [3 /*break*/, 3];
                    audioMime = audioFile.type || 'audio/webm';
                    _b = (_a = Buffer).from;
                    return [4 /*yield*/, audioFile.arrayBuffer()];
                case 2:
                    audioBuffer = _b.apply(_a, [_j.sent()]);
                    _j.label = 3;
                case 3: return [3 /*break*/, 6];
                case 4: return [4 /*yield*/, req.json()];
                case 5:
                    body = _j.sent();
                    wzRef = String(body.wz_ref || '').trim();
                    rawText = String(body.raw_text || '').trim();
                    driverName = String(body.driver_name || 'Kierowca').trim();
                    siteId = body.site_id || null;
                    siteNameHint = (body.site_name ? String(body.site_name).trim() : '') || null;
                    explicitVendorHint = (body.vendor_hint ? String(body.vendor_hint).trim() : '') || null;
                    explicitVendorNipHint = (body.vendor_nip_hint ? String(body.vendor_nip_hint).replace(/\D/g, '') : '') || null;
                    explicitPurchaseMode = body.purchase_mode || '';
                    explicitEventDate = String(body.event_date || '').trim();
                    explicitDeclaredLineCount = typeof body.declared_line_count === 'number' ? body.declared_line_count : 0;
                    if (Array.isArray(body.pre_parsed_items)) {
                        preParsedItems = body.pre_parsed_items;
                    }
                    skipAi = Boolean(body.skip_ai);
                    if (typeof body.is_repair_expense === 'boolean') {
                        explicitIsRepairExpense = body.is_repair_expense;
                    }
                    if (body.purpose_note)
                        explicitPurposeNote = String(body.purpose_note).trim() || null;
                    _j.label = 6;
                case 6:
                    if (!rawText && !audioBuffer && !(preParsedItems && preParsedItems.length > 0)) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane jest nagranie audio, treść meldunku (raw_text) lub pozycje.' }, { status: 400 })];
                    }
                    eventDate = /^\d{4}-\d{2}-\d{2}$/.test(explicitEventDate)
                        ? explicitEventDate
                        : new Date().toISOString().slice(0, 10);
                    parsedItems = preParsedItems || [];
                    vendorHint = explicitVendorHint;
                    siteHint = siteNameHint;
                    transcript = rawText;
                    aiMode = '';
                    declaredLineCount = explicitDeclaredLineCount || 0;
                    shouldCallGemini = !skipAi &&
                        (Boolean(audioBuffer && !preParsedItems) || (!preParsedItems && Boolean(rawText)));
                    if (!shouldCallGemini) return [3 /*break*/, 8];
                    parts = [];
                    if (audioBuffer) {
                        parts.push({
                            inlineData: {
                                mimeType: audioMime,
                                data: audioBuffer.toString('base64'),
                            },
                        });
                    }
                    parts.push({
                        text: "Jeste\u015B asystentem logistyki budowlanej PESAM. Przeanalizuj meldunek kierowcy".concat(rawText ? ": \"".concat(rawText, "\"") : ' z załączonego nagrania audio.', "\n\nWyci\u0105gnij dok\u0142adnie:\n1. transcript: pe\u0142na transkrypcja wypowiedzi po polsku.\n2. purchase_mode:\n   - \"DIRECT_KSEF\" je\u015Bli kierowca m\u00F3wi \"faktura na KSeF\", \"na faktur\u0119\", \"bez WZ\", \"zakup bezpo\u015Bredni\".\n   - \"WZ_DELIVERY\" je\u015Bli m\u00F3wi \"na WZ\", \"mam WZ\", \"wz-ka\" albo podaje numer WZ.\n   - Je\u015Bli niejasne, zwr\u00F3\u0107 \"DIRECT_KSEF\" gdy nie ma WZ.\n3. declared_line_count: liczba pozycji je\u015Bli kierowca j\u0105 poda\u0142 (np. \"6 pozycji\" -> 6). Je\u015Bli brak -> 0.\n4. vendor_hint: nazwa sklepu / hurtowni (np. \"CMB\", \"SIG\", \"Castorama\", \"Ogrodnik\").\n5. site_hint: nazwa budowy / miejscowo\u015Bci (np. \"Kielce\", \"Ryglice\").\n6. items: lista wymienionych materia\u0142\u00F3w/pozycji kotwicz\u0105cych (np. \"w tym 30 p\u0142yt OSB\" -> name: \"p\u0142yty OSB\", quantity: 30, unit: \"szt\"; je\u015Bli nie podano ilo\u015Bci -> quantity: null, unit: null)."),
                    });
                    return [4 /*yield*/, ai.models.generateContent({
                            model: audioBuffer ? 'gemini-2.5-flash' : 'gemini-2.5-flash-lite',
                            contents: [{ role: 'user', parts: parts }],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        transcript: { type: genai_1.Type.STRING },
                                        purchase_mode: { type: genai_1.Type.STRING },
                                        declared_line_count: { type: genai_1.Type.INTEGER },
                                        vendor_hint: { type: genai_1.Type.STRING },
                                        site_hint: { type: genai_1.Type.STRING },
                                        items: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: { type: genai_1.Type.STRING },
                                                    quantity: { type: genai_1.Type.NUMBER, nullable: true },
                                                    unit: { type: genai_1.Type.STRING, nullable: true },
                                                },
                                                required: ['name'],
                                            },
                                        },
                                    },
                                    required: ['items'],
                                },
                            },
                        })];
                case 7:
                    response = _j.sent();
                    try {
                        aiJson = JSON.parse(response.text || '{}');
                        if (!preParsedItems)
                            parsedItems = aiJson.items || [];
                        // Priorytet wyborów klikniętych nad zgadywaniem z tekstu:
                        if (!explicitVendorHint && ((_e = aiJson.vendor_hint) === null || _e === void 0 ? void 0 : _e.trim())) {
                            vendorHint = aiJson.vendor_hint.trim();
                        }
                        if (!siteId && !siteNameHint && ((_f = aiJson.site_hint) === null || _f === void 0 ? void 0 : _f.trim())) {
                            siteHint = aiJson.site_hint.trim();
                        }
                        if (!transcript && ((_g = aiJson.transcript) === null || _g === void 0 ? void 0 : _g.trim())) {
                            transcript = aiJson.transcript.trim();
                        }
                        else if (audioBuffer && ((_h = aiJson.transcript) === null || _h === void 0 ? void 0 : _h.trim())) {
                            transcript = aiJson.transcript.trim();
                        }
                        if (aiJson.purchase_mode === 'DIRECT_KSEF' || aiJson.purchase_mode === 'WZ_DELIVERY') {
                            aiMode = aiJson.purchase_mode;
                        }
                        if (!declaredLineCount && typeof aiJson.declared_line_count === 'number' && aiJson.declared_line_count > 0) {
                            declaredLineCount = aiJson.declared_line_count;
                        }
                    }
                    catch (_l) {
                        if (!preParsedItems)
                            parsedItems = [];
                    }
                    _j.label = 8;
                case 8:
                    finalText = transcript ||
                        rawText ||
                        (parsedItems.length > 0
                            ? parsedItems
                                .map(function (i) { return (i.quantity != null ? "".concat(i.quantity, " ").concat(i.unit || 'szt', " ").concat(i.name) : i.name); })
                                .join(', ')
                            : '[Nagranie audio kierowcy]');
                    finalMode = explicitPurchaseMode === 'DIRECT_KSEF' || explicitPurchaseMode === 'WZ_DELIVERY'
                        ? explicitPurchaseMode
                        : wzRef
                            ? 'WZ_DELIVERY'
                            : aiMode || (/ksef|na\s+faktur|bez\s+wz/i.test(finalText) ? 'DIRECT_KSEF' : 'WZ_DELIVERY');
                    effectiveWzRef = wzRef
                        ? wzRef.toUpperCase()
                        : finalMode === 'DIRECT_KSEF'
                            ? 'DIRECT_KSEF'
                            : 'WZ_PENDING';
                    if (!finalText) return [3 /*break*/, 10];
                    return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)([finalText])];
                case 9:
                    _c = _j.sent();
                    return [3 /*break*/, 11];
                case 10:
                    _c = null;
                    _j.label = 11;
                case 11:
                    noteEmbMap = _c;
                    noteEmbedding = noteEmbMap === null || noteEmbMap === void 0 ? void 0 : noteEmbMap.get(finalText.trim());
                    return [4 /*yield*/, admin_1.adminDb.collection('driver_wz_notes').add(__assign(__assign({ wz_ref: effectiveWzRef, purchase_mode: finalMode, declared_line_count: declaredLineCount || null, raw_text: finalText }, (noteEmbedding ? { note_embedding: noteEmbedding } : {})), { vendor_hint: vendorHint, vendor_nip_hint: explicitVendorNipHint || null, site_hint: siteHint, items: parsedItems, driver_name: driverName || 'Kierowca', site_id: siteId || null, source: audioBuffer ? 'VOICE_AUDIO' : preParsedItems ? 'WIZARD_PARSED' : 'MANUAL_TEXT', event_date: eventDate, matched_document_no: null, matched_document_type: null, created_at_iso: new Date().toISOString(), createdAt: firestore_1.FieldValue.serverTimestamp() }))];
                case 12:
                    docRef = _j.sent();
                    _j.label = 13;
                case 13:
                    _j.trys.push([13, 19, , 20]);
                    if (!(explicitIsRepairExpense !== null)) return [3 /*break*/, 14];
                    _d = { is_repair_expense: explicitIsRepairExpense, purpose_note: explicitPurposeNote };
                    return [3 /*break*/, 16];
                case 14: return [4 /*yield*/, (0, site_expense_sync_1.detectRepairIntentFromNote)(finalText)];
                case 15:
                    _d = _j.sent();
                    _j.label = 16;
                case 16:
                    repairEval = _d;
                    if (!(repairEval.is_repair_expense && (siteId || siteHint))) return [3 /*break*/, 18];
                    titleFromItems = parsedItems.length > 0
                        ? parsedItems.slice(0, 2).map(function (i) { return i.name; }).join(', ')
                        : repairEval.purpose_note || 'Zakup naprawczy (zgłoszenie kierowcy)';
                    return [4 /*yield*/, (0, site_expense_sync_1.createPendingSiteExpense)({
                            siteId: siteId || siteHint || 'UNASSIGNED',
                            siteName: siteHint || siteId || 'Budowa',
                            title: titleFromItems,
                            category: 'NAPRAWA',
                            amount: 0,
                            awaitingAmount: true,
                            date: eventDate,
                            notes: repairEval.purpose_note || finalText,
                            sourceType: finalMode === 'DIRECT_KSEF' ? 'KSEF_VOICE_REPAIR' : 'WZ_REPAIR',
                            linkedDocType: 'DRIVER_NOTE',
                            linkedDocId: docRef.id,
                            linkedDocNo: wzRef ? wzRef.toUpperCase() : null,
                            linkedNoteId: docRef.id,
                            vendorName: vendorHint,
                            itemsPreview: parsedItems.map(function (i) {
                                var _a, _b;
                                return ({
                                    name: i.name,
                                    quantity: (_a = i.quantity) !== null && _a !== void 0 ? _a : undefined,
                                    unit: (_b = i.unit) !== null && _b !== void 0 ? _b : undefined,
                                });
                            }),
                            reportedByName: driverName || 'Kierowca',
                        })];
                case 17:
                    _j.sent();
                    _j.label = 18;
                case 18: return [3 /*break*/, 20];
                case 19:
                    expErr_1 = _j.sent();
                    console.warn('[driver-note] Błąd tworzenia wpisu site_expenses:', expErr_1);
                    return [3 /*break*/, 20];
                case 20: return [2 /*return*/, server_1.NextResponse.json({
                        success: true,
                        note_id: docRef.id,
                        wz_ref: effectiveWzRef,
                        purchase_mode: finalMode,
                        declared_line_count: declaredLineCount || null,
                        transcript: finalText,
                        vendor_hint: vendorHint,
                        vendor_nip_hint: explicitVendorNipHint || null,
                        site_hint: siteHint,
                        event_date: eventDate,
                        extracted_items: parsedItems,
                    })];
                case 21:
                    error_1 = _j.sent();
                    console.error('[driver-note] Błąd:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || 'Błąd serwera' }, { status: 500 })];
                case 22: return [2 /*return*/];
            }
        });
    });
}
