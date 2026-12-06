"use strict";
// src/lib/biuro/site-expense-sync.ts
// Pomocnik serwerowy do tworzenia wpisów `site_expenses` w statusie `PENDING_CONSERVATOR`
// oraz automatycznej aktualizacji kwoty po sparowaniu WZ / notatki kierowcy z fakturą KSeF.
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
exports.detectRepairIntentFromNote = detectRepairIntentFromNote;
exports.createPendingSiteExpense = createPendingSiteExpense;
exports.syncLinkedSiteExpensesAmount = syncLinkedSiteExpensesAmount;
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var item_embedding_service_1 = require("@/lib/biuro/normalization/item-embedding.service");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
function detectRepairIntentFromNote(noteText) {
    return __awaiter(this, void 0, void 0, function () {
        var cleaned, response, parsed, _a, repairRegex, matched;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    cleaned = (noteText || '').trim();
                    if (!cleaned) {
                        return [2 /*return*/, { is_repair_expense: false, purpose_note: null }];
                    }
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                            model: 'gemini-2.5-flash-lite',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        {
                                            text: "Przeanalizuj notatk\u0119 kierowcy do dokumentu zakupu (WZ/Faktura): \"".concat(cleaned, "\".\nCzy notatka wskazuje na napraw\u0119, wymian\u0119 uszkodzonego sprz\u0119tu, zakup cz\u0119\u015Bci zamiennych lub koszt serwisowy powi\u0105zany ze zwrotem/uszkodzeniem z budowy (np. \"do zwr\u00F3conej uszkodzonej lampy z budowy\", \"cz\u0119\u015Bci do naprawy zag\u0119szczarki\", \"wymiana zepsutej wtyczki\")?\nZwr\u00F3\u0107 JSON:\n- is_repair_expense: true je\u015Bli to zakup naprawczy/serwisowy/wymiana uszkodzonego sprz\u0119tu, false je\u015Bli to zwyk\u0142y zakup materia\u0142\u00F3w budowlanych na budow\u0119.\n- purpose_note: kr\u00F3tkie podsumowanie celu/uwagi lub null je\u015Bli brak."),
                                        },
                                    ],
                                },
                            ],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        is_repair_expense: { type: genai_1.Type.BOOLEAN },
                                        purpose_note: { type: genai_1.Type.STRING, nullable: true },
                                    },
                                    required: ['is_repair_expense'],
                                },
                            },
                        }, { label: 'detect-repair-intent' })];
                case 2:
                    response = _b.sent();
                    parsed = JSON.parse(response.text || '{}');
                    return [2 /*return*/, {
                            is_repair_expense: Boolean(parsed.is_repair_expense),
                            purpose_note: parsed.purpose_note ? String(parsed.purpose_note).trim() : cleaned,
                        }];
                case 3:
                    _a = _b.sent();
                    repairRegex = /napraw|uszkodz|zepsut|zwr[óo]con|serwis|wymian|awari|rozdzieln/i;
                    matched = repairRegex.test(cleaned);
                    return [2 /*return*/, {
                            is_repair_expense: matched,
                            purpose_note: matched ? cleaned : null,
                        }];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function createPendingSiteExpense(params) {
    return __awaiter(this, void 0, void 0, function () {
        var numericAmount, awaiting, noteTextForEmb, noteEmbMap, _a, noteEmbedding, docRef;
        var _b, _c, _d, _e, _f, _g;
        return __generator(this, function (_h) {
            switch (_h.label) {
                case 0:
                    numericAmount = typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0
                        ? Math.round(params.amount * 100) / 100
                        : 0;
                    awaiting = params.awaitingAmount !== undefined ? params.awaitingAmount : numericAmount <= 0;
                    noteTextForEmb = [params.title, params.notes].filter(Boolean).join(' — ').trim();
                    if (!noteTextForEmb) return [3 /*break*/, 2];
                    return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)([noteTextForEmb])];
                case 1:
                    _a = _h.sent();
                    return [3 /*break*/, 3];
                case 2:
                    _a = null;
                    _h.label = 3;
                case 3:
                    noteEmbMap = _a;
                    noteEmbedding = noteEmbMap === null || noteEmbMap === void 0 ? void 0 : noteEmbMap.get(noteTextForEmb);
                    return [4 /*yield*/, admin_1.adminDb.collection('site_expenses').add(__assign(__assign({ siteId: params.siteId, siteName: params.siteName || params.siteId, title: params.title.trim() || 'Zakup / naprawa na budowę', category: params.category || 'NAPRAWA', amount: numericAmount, awaiting_amount: awaiting, date: params.date || new Date().toISOString().slice(0, 10), notes: (params.notes || '').trim() }, (noteEmbedding ? { note_embedding: noteEmbedding } : {})), { approval_status: 'PENDING_CONSERVATOR', source_type: params.sourceType, linked_doc_type: params.linkedDocType, linked_doc_id: (_b = params.linkedDocId) !== null && _b !== void 0 ? _b : null, linked_doc_no: (_c = params.linkedDocNo) !== null && _c !== void 0 ? _c : null, linked_note_id: (_d = params.linkedNoteId) !== null && _d !== void 0 ? _d : null, vendor_name: (_e = params.vendorName) !== null && _e !== void 0 ? _e : null, source_file: (_f = params.sourceFile) !== null && _f !== void 0 ? _f : null, items_preview: (_g = params.itemsPreview) !== null && _g !== void 0 ? _g : [], reportedByUid: params.reportedByUid || 'DRIVER_APP', reportedByName: params.reportedByName || 'Kierowca', createdAt: new Date().toISOString() }))];
                case 4:
                    docRef = _h.sent();
                    return [2 /*return*/, docRef.id];
            }
        });
    });
}
function syncLinkedSiteExpensesAmount(opts) {
    return __awaiter(this, void 0, void 0, function () {
        var _a, linkedDocIds, _b, linkedDocNos, _c, linkedNoteIds, amount, roundedAmount, matchedRefs, collect, updated, _i, _d, ref;
        var _this = this;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    _a = opts.linkedDocIds, linkedDocIds = _a === void 0 ? [] : _a, _b = opts.linkedDocNos, linkedDocNos = _b === void 0 ? [] : _b, _c = opts.linkedNoteIds, linkedNoteIds = _c === void 0 ? [] : _c, amount = opts.amount;
                    if (!Number.isFinite(amount) || amount <= 0)
                        return [2 /*return*/, 0];
                    roundedAmount = Math.round(amount * 100) / 100;
                    matchedRefs = new Map();
                    collect = function (field, values) { return __awaiter(_this, void 0, void 0, function () {
                        var cleanValues, _i, cleanValues_1, val, snap, _a, _b, doc, data, _c;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0:
                                    cleanValues = Array.from(new Set(values.map(function (v) { return v === null || v === void 0 ? void 0 : v.trim(); }).filter(Boolean)));
                                    _i = 0, cleanValues_1 = cleanValues;
                                    _d.label = 1;
                                case 1:
                                    if (!(_i < cleanValues_1.length)) return [3 /*break*/, 6];
                                    val = cleanValues_1[_i];
                                    _d.label = 2;
                                case 2:
                                    _d.trys.push([2, 4, , 5]);
                                    return [4 /*yield*/, admin_1.adminDb.collection('site_expenses').where(field, '==', val).get()];
                                case 3:
                                    snap = _d.sent();
                                    for (_a = 0, _b = snap.docs; _a < _b.length; _a++) {
                                        doc = _b[_a];
                                        data = doc.data();
                                        if (data.awaiting_amount || !data.amount || data.amount === 0) {
                                            matchedRefs.set(doc.id, doc.ref);
                                        }
                                    }
                                    return [3 /*break*/, 5];
                                case 4:
                                    _c = _d.sent();
                                    return [3 /*break*/, 5];
                                case 5:
                                    _i++;
                                    return [3 /*break*/, 1];
                                case 6: return [2 /*return*/];
                            }
                        });
                    }); };
                    return [4 /*yield*/, Promise.all([
                            collect('linked_doc_id', linkedDocIds),
                            collect('linked_doc_no', linkedDocNos),
                            collect('linked_note_id', linkedNoteIds),
                        ])];
                case 1:
                    _e.sent();
                    updated = 0;
                    _i = 0, _d = matchedRefs.values();
                    _e.label = 2;
                case 2:
                    if (!(_i < _d.length)) return [3 /*break*/, 5];
                    ref = _d[_i];
                    return [4 /*yield*/, ref.update(__assign({ amount: roundedAmount, awaiting_amount: false, amount_synced_at: new Date().toISOString() }, (opts.invoiceNo ? { amount_synced_from_invoice: opts.invoiceNo } : {})))];
                case 3:
                    _e.sent();
                    updated++;
                    _e.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: return [2 /*return*/, updated];
            }
        });
    });
}
