"use strict";
// src/app/api/biuro/verify-wz/route.ts
// Moduł weryfikacji WZ przez porównanie z notatką kierowcy.
//
// Logika (wg biuro-ai.md §Moduł 2 + §3.5):
//   1. Szukaj w Firestore driver_wz_notes gdzie wz_ref == document_number z WZ
//   2. Brak notatki → HITL_NO_NOTE
//   3. Jest notatka → Gemini semantycznie porównuje pozycje
//   4. ≥1 pozycja: name semantycznie OK + quantity ±5% → AUTO_VERIFIED
//   5. Wszystkie rozbieżne → HITL_MISMATCH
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
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.runtime = 'nodejs';
// ─── Handler ─────────────────────────────────────────────────────────────────
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var start, body, _a, document_number, wzItems, baseNumber, normalizedDocNumber, notesRef, q, snapshot, ms_1, response_1, noteDoc, noteData, driverItems, matchedPairs, fullMatches, nameMatches, verdict, confidence, summary, ms, response, error_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    start = performance.now();
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 5, , 6]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _b.sent();
                    _a = body, document_number = _a.document_number, wzItems = _a.items;
                    if (!document_number) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Wymagane pole: document_number' }, { status: 400 })];
                    }
                    baseNumber = document_number.replace(/\/[A-Z]{2,4}$/i, '').trim().toUpperCase();
                    normalizedDocNumber = document_number.trim().toUpperCase();
                    notesRef = (0, firestore_1.collection)(config_1.db, 'driver_wz_notes');
                    q = (0, firestore_1.query)(notesRef, (0, firestore_1.where)('wz_ref', '>=', baseNumber), (0, firestore_1.where)('wz_ref', '<=', baseNumber + '\uf8ff'), (0, firestore_1.orderBy)('wz_ref'), (0, firestore_1.orderBy)('createdAt', 'desc'), (0, firestore_1.limit)(5));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 3:
                    snapshot = _b.sent();
                    if (snapshot.empty) {
                        ms_1 = Math.round(performance.now() - start);
                        response_1 = {
                            verdict: 'HITL_NO_NOTE',
                            confidence: 0,
                            document_number: normalizedDocNumber,
                            note_found: false,
                            matched_pairs: [],
                            summary: "Brak notatki kierowcy dla WZ \"".concat(document_number, "\". Wymagana r\u0119czna weryfikacja."),
                            execution_time_ms: ms_1
                        };
                        return [2 /*return*/, server_1.NextResponse.json({ success: true, data: response_1 })];
                    }
                    noteDoc = snapshot.docs[0];
                    noteData = noteDoc.data();
                    driverItems = noteData.items || [];
                    return [4 /*yield*/, semanticMatch(driverItems, wzItems || [])];
                case 4:
                    matchedPairs = _b.sent();
                    fullMatches = matchedPairs.filter(function (p) { return p.verdict === 'MATCH'; });
                    nameMatches = matchedPairs.filter(function (p) { return p.verdict === 'NAME_OK_QTY_DIFF'; });
                    verdict = void 0;
                    confidence = void 0;
                    summary = void 0;
                    if (fullMatches.length >= 1) {
                        verdict = 'AUTO_VERIFIED';
                        confidence = Math.min(0.99, 0.75 + fullMatches.length * 0.08);
                        summary = "\u2705 AUTO_VERIFIED \u2014 ".concat(fullMatches.length, " pozycja/-e w pe\u0142ni zgodna/-e z notatk\u0105 kierowcy ").concat(noteData.driver_name || '', ". Dokument przyj\u0119ty bez HITL.");
                    }
                    else if (nameMatches.length >= 1) {
                        verdict = 'PARTIAL_MATCH';
                        confidence = 0.5 + nameMatches.length * 0.1;
                        summary = "\u26A0\uFE0F PARTIAL_MATCH \u2014 ".concat(nameMatches.length, " pozycja/-e rozpoznana/-e semantycznie, ale ilo\u015Bci si\u0119 r\u00F3\u017Cni\u0105. Zalecana weryfikacja cz\u0142owieka.");
                    }
                    else {
                        verdict = 'HITL_MISMATCH';
                        confidence = 0.1;
                        summary = "\uD83D\uDEA8 HITL_MISMATCH \u2014 \u017Cadna pozycja z notatki kierowcy nie pasuje do WZ. Wymagana r\u0119czna weryfikacja.";
                    }
                    ms = Math.round(performance.now() - start);
                    response = {
                        verdict: verdict,
                        confidence: Math.round(confidence * 100) / 100,
                        document_number: normalizedDocNumber,
                        note_found: true,
                        note_id: noteDoc.id,
                        driver_name: noteData.driver_name,
                        driver_raw_text: noteData.raw_text,
                        matched_pairs: matchedPairs,
                        summary: summary,
                        execution_time_ms: ms
                    };
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, data: response })];
                case 5:
                    error_1 = _b.sent();
                    console.error('[verify-wz] Błąd:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || 'Błąd serwera' }, { status: 500 })];
                case 6: return [2 /*return*/];
            }
        });
    });
}
// ─── Semantic Matcher (Gemini Flash-Lite) ─────────────────────────────────────
function semanticMatch(driverItems, wzItems) {
    return __awaiter(this, void 0, void 0, function () {
        var driverList, wzList, prompt, response, aiMatches, parsed, result, _loop_1, _i, aiMatches_1, m;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (driverItems.length === 0 || wzItems.length === 0) {
                        return [2 /*return*/, []];
                    }
                    driverList = driverItems.map(function (it, i) {
                        return "  D".concat(i + 1, ". \"").concat(it.name, "\" \u2014 ilo\u015B\u0107: ").concat(it.quantity, " ").concat(it.unit);
                    }).join('\n');
                    wzList = wzItems.map(function (it) {
                        return "  W".concat(it.lp, ". \"").concat(it.name, "\" \u2014 ilo\u015B\u0107: ").concat(it.quantity, " ").concat(it.unit);
                    }).join('\n');
                    prompt = "Jeste\u015B ekspertem materia\u0142\u00F3w budowlanych w polskiej firmie. Por\u00F3wnaj semantycznie pozycje podane przez kierowc\u0119 z pozycjami z dokumentu WZ.\n\nPOZYCJE KIEROWCY (potoczne nazwy z budowy):\n".concat(driverList, "\n\nPOZYCJE Z DOKUMENTU WZ (oficjalne nazwy handlowe):\n").concat(wzList, "\n\nZASADY OCENY:\n- \"regipsy\" = \"P\u0142yta G-K\" = \"P\u0141YTA GKBI\" = \"KNAUF GKB\" \u2192 semantycznie to samo\n- \"profile\" = \"PROFIL C\" = \"PROFIL UA\" = \"PROFIL CD\" \u2192 ta sama rodzina, ale typ mo\u017Ce si\u0119 r\u00F3\u017Cni\u0107\n- \"ta\u015Bma\" = \"TA\u015AMA DYLATACYJNA\" = \"ta\u015Bma uszczelniaj\u0105ca\" \u2192 semantycznie to samo\n- \"wiert\u0142o\" samotnie = \"WIERT\u0141O DO METALU\", \"WIERT\u0141O DO BETONU\" itp. \u2192 semantycznie to samo\n- Ilo\u015B\u0107 uznaj za zgodn\u0105 je\u015Bli r\u00F3\u017Cnica \u2264 5% (tolerancja zaokr\u0105gle\u0144)\n- Je\u015Bli kierowca nie poda\u0142 ilo\u015Bci (0) \u2192 quantity_match = true (nie oceniamy)\n\nDla ka\u017Cdej pozycji kierowcy wska\u017C najlepiej pasuj\u0105c\u0105 pozycj\u0119 z WZ (lub null je\u015Bli brak).");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash-lite',
                            contents: [{ role: 'user', parts: [{ text: prompt }] }],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        matches: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    driver_index: { type: genai_1.Type.INTEGER, description: 'Indeks pozycji kierowcy (0-based).' },
                                                    wz_lp: { type: genai_1.Type.INTEGER, description: 'Numer lp pozycji WZ. -1 jeśli brak dopasowania.' },
                                                    name_match_score: { type: genai_1.Type.NUMBER, description: 'Ocena semantycznego podobieństwa nazw: 0.0–1.0.' },
                                                    quantity_match: { type: genai_1.Type.BOOLEAN, description: 'Czy ilość jest zgodna (±5%).' },
                                                    explanation: { type: genai_1.Type.STRING, description: 'Krótkie uzasadnienie (max 1 zdanie).' }
                                                },
                                                required: ['driver_index', 'wz_lp', 'name_match_score', 'quantity_match', 'explanation']
                                            }
                                        }
                                    },
                                    required: ['matches']
                                }
                            }
                        })];
                case 1:
                    response = _a.sent();
                    aiMatches = [];
                    try {
                        parsed = JSON.parse(response.text || '{}');
                        aiMatches = parsed.matches || [];
                    }
                    catch (_b) {
                        aiMatches = [];
                    }
                    result = [];
                    _loop_1 = function (m) {
                        var driverItem = driverItems[m.driver_index];
                        if (!driverItem)
                            return "continue";
                        var wzItem = wzItems.find(function (w) { return w.lp === m.wz_lp; }) || null;
                        if (!wzItem) {
                            result.push({
                                driver_item: driverItem,
                                wz_item: { lp: -1, name: '(brak dopasowania)', quantity: 0, unit: '' },
                                name_match_score: 0,
                                quantity_match: false,
                                verdict: 'NO_MATCH',
                                explanation: m.explanation || 'Brak pasującej pozycji w WZ.'
                            });
                            return "continue";
                        }
                        var verdict = void 0;
                        if (m.name_match_score >= 0.75 && m.quantity_match) {
                            verdict = 'MATCH';
                        }
                        else if (m.name_match_score >= 0.75) {
                            verdict = 'NAME_OK_QTY_DIFF';
                        }
                        else {
                            verdict = 'NO_MATCH';
                        }
                        result.push({
                            driver_item: driverItem,
                            wz_item: wzItem,
                            name_match_score: m.name_match_score,
                            quantity_match: m.quantity_match,
                            verdict: verdict,
                            explanation: m.explanation
                        });
                    };
                    for (_i = 0, aiMatches_1 = aiMatches; _i < aiMatches_1.length; _i++) {
                        m = aiMatches_1[_i];
                        _loop_1(m);
                    }
                    return [2 /*return*/, result];
            }
        });
    });
}
