'use client';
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
exports.default = WzDriverVerifier;
// src/components/biuro/WzDriverVerifier.tsx
// Panel testowy: wpisz ręcznie co "kierowca nagral" i uruchom weryfikację WZ.
// Docelowo zastąpiony prawdziwym modułem audio z /plac.
var react_1 = require("react");
var VERDICT_STYLES = {
    AUTO_VERIFIED: { bg: 'bg-emerald-50', border: 'border-emerald-400', icon: '✅', label: 'AUTO-ZWALIDOWANY' },
    PARTIAL_MATCH: { bg: 'bg-amber-50', border: 'border-amber-400', icon: '⚠️', label: 'CZĘŚCIOWE TRAFIENIE' },
    HITL_MISMATCH: { bg: 'bg-red-50', border: 'border-red-400', icon: '🚨', label: 'HITL — ROZBIEŻNOŚĆ' },
    HITL_NO_NOTE: { bg: 'bg-slate-50', border: 'border-slate-400', icon: '🔍', label: 'HITL — BRAK NOTATKI' },
};
function WzDriverVerifier(_a) {
    var _this = this;
    var _b = _a.prefillWzNumber, prefillWzNumber = _b === void 0 ? '' : _b, _c = _a.prefillItems, prefillItems = _c === void 0 ? [] : _c;
    // ── Krok 1: Zapisz notatkę kierowcy ──────────────────────────────────────
    var _d = (0, react_1.useState)(prefillWzNumber), wzRef = _d[0], setWzRef = _d[1];
    var _e = (0, react_1.useState)(''), driverText = _e[0], setDriverText = _e[1];
    var _f = (0, react_1.useState)(''), driverName = _f[0], setDriverName = _f[1];
    var _g = (0, react_1.useState)(false), savingNote = _g[0], setSavingNote = _g[1];
    var _h = (0, react_1.useState)(null), savedNote = _h[0], setSavedNote = _h[1];
    var _j = (0, react_1.useState)(null), saveError = _j[0], setSaveError = _j[1];
    // ── Krok 2: Weryfikacja WZ ────────────────────────────────────────────────
    var _k = (0, react_1.useState)(prefillWzNumber), verifyWzNumber = _k[0], setVerifyWzNumber = _k[1];
    var _l = (0, react_1.useState)(prefillItems), verifyItems = _l[0], setVerifyItems = _l[1];
    var _m = (0, react_1.useState)(prefillItems.length > 0
        ? JSON.stringify(prefillItems, null, 2)
        : "[\n  { \"lp\": 1, \"name\": \"PROFIL C 50/3 MB PRO\", \"quantity\": 27, \"unit\": \"szt\" },\n  { \"lp\": 2, \"name\": \"TA\u015AMA DYLATACYJNA 50mm\", \"quantity\": 2, \"unit\": \"rolka\" }\n]"), verifyItemsJson = _m[0], setVerifyItemsJson = _m[1];
    var _o = (0, react_1.useState)(false), verifying = _o[0], setVerifying = _o[1];
    var _p = (0, react_1.useState)(null), verifyResult = _p[0], setVerifyResult = _p[1];
    var _q = (0, react_1.useState)(null), verifyError = _q[0], setVerifyError = _q[1];
    // ─── Zapis notatki ────────────────────────────────────────────────────────
    var handleSaveNote = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, data, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!wzRef.trim() || !driverText.trim())
                        return [2 /*return*/];
                    setSavingNote(true);
                    setSaveError(null);
                    setSavedNote(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/driver-note', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                wz_ref: wzRef.trim(),
                                raw_text: driverText.trim(),
                                driver_name: driverName.trim() || 'Tester',
                                site_id: null
                            })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    if (!res.ok)
                        throw new Error(data.error || 'Błąd zapisu');
                    setSavedNote({ id: data.note_id, items: data.extracted_items || [] });
                    // automatycznie uzupełnij numer WZ do weryfikacji
                    setVerifyWzNumber(wzRef.trim());
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    setSaveError(err_1.message);
                    return [3 /*break*/, 6];
                case 5:
                    setSavingNote(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // ─── Weryfikacja ──────────────────────────────────────────────────────────
    var handleVerify = function () { return __awaiter(_this, void 0, void 0, function () {
        var items, res, data, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setVerifying(true);
                    setVerifyError(null);
                    setVerifyResult(null);
                    items = verifyItems;
                    if (verifyItemsJson.trim()) {
                        try {
                            items = JSON.parse(verifyItemsJson);
                        }
                        catch (_b) {
                            setVerifyError('Nieprawidłowy JSON pozycji WZ.');
                            setVerifying(false);
                            return [2 /*return*/];
                        }
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/verify-wz', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                document_number: verifyWzNumber.trim(),
                                items: items
                            })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _a.sent();
                    if (!res.ok)
                        throw new Error(data.error || 'Błąd weryfikacji');
                    setVerifyResult(data.data);
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _a.sent();
                    setVerifyError(err_2.message);
                    return [3 /*break*/, 6];
                case 5:
                    setVerifying(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // ─── Render ───────────────────────────────────────────────────────────────
    return (<div className="space-y-6">
            <div className="flex items-center gap-2 mb-1">
                <span className="text-xl">🧪</span>
                <h2 className="text-base font-bold text-slate-800">Weryfikacja WZ przez Notatkę Kierowcy</h2>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">TRYB TESTOWY</span>
            </div>
            <p className="text-xs text-slate-500">
                Symuluj notatkę kierowcy (w produkcji: nagranie audio z /plac). Następnie uruchom weryfikację semantyczną.
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* ── KROK 1: Notatka kierowcy ── */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 bg-blue-600 text-white text-xs font-bold rounded-full flex items-center justify-center">1</span>
                        <h3 className="font-semibold text-slate-700 text-sm">Notatka kierowcy (ręczna / testowa)</h3>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Numer WZ z dokumentu</label>
                        <input type="text" value={wzRef} onChange={function (e) { return setWzRef(e.target.value); }} placeholder="np. WZT/963/11/2026/DE" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-400"/>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Imię kierowcy (opcjonalne)</label>
                        <input type="text" value={driverName} onChange={function (e) { return setDriverName(e.target.value); }} placeholder="np. Jan Kowalski" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"/>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Co kierowca powiedział / napisał</label>
                        <textarea value={driverText} onChange={function (e) { return setDriverText(e.target.value); }} rows={4} placeholder={'np. "Wziąłem 27 profili, 2 rolki taśmy i jedno wiertło, WZ numer 963"'} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"/>
                    </div>

                    <button onClick={handleSaveNote} disabled={savingNote || !wzRef.trim() || !driverText.trim()} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition-colors flex items-center justify-center gap-2">
                        {savingNote ? (<><span className="animate-spin">⏳</span> Przetwarzam i zapisuję...</>) : (<><span>💾</span> Zapisz notatkę do Firestore</>)}
                    </button>

                    {saveError && (<div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700">
                            ❌ {saveError}
                        </div>)}

                    {savedNote && (<div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-2">
                            <p className="text-xs font-semibold text-emerald-800">✅ Zapisano! ID: <code className="font-mono">{savedNote.id}</code></p>
                            <p className="text-xs text-emerald-700">Gemini wyciągnął <strong>{savedNote.items.length}</strong> pozycji:</p>
                            <ul className="text-xs text-emerald-800 space-y-0.5">
                                {savedNote.items.map(function (it, i) { return (<li key={i} className="font-mono">
                                        → {it.name} × {it.quantity} {it.unit}
                                    </li>); })}
                            </ul>
                        </div>)}
                </div>

                {/* ── KROK 2: Weryfikacja WZ ── */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 bg-purple-600 text-white text-xs font-bold rounded-full flex items-center justify-center">2</span>
                        <h3 className="font-semibold text-slate-700 text-sm">Weryfikacja semantyczna</h3>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Numer dokumentu WZ (do weryfikacji)</label>
                        <input type="text" value={verifyWzNumber} onChange={function (e) { return setVerifyWzNumber(e.target.value); }} placeholder="np. WZT/963/11/2026/DE" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-400"/>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Pozycje z WZ (JSON)</label>
                        <textarea value={verifyItemsJson} onChange={function (e) { return setVerifyItemsJson(e.target.value); }} rows={6} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-purple-400 resize-none bg-slate-50"/>
                    </div>

                    <button onClick={handleVerify} disabled={verifying || !verifyWzNumber.trim()} className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition-colors flex items-center justify-center gap-2">
                        {verifying ? (<><span className="animate-spin">⏳</span> Analizuję semantycznie...</>) : (<><span>🔍</span> Uruchom weryfikację WZ</>)}
                    </button>

                    {verifyError && (<div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700">
                            ❌ {verifyError}
                        </div>)}
                </div>
            </div>

            {/* ── Wynik weryfikacji ── */}
            {verifyResult && (function () {
            var style = VERDICT_STYLES[verifyResult.verdict];
            return (<div className={"".concat(style.bg, " border-2 ").concat(style.border, " rounded-xl p-5 space-y-4")}>
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-2xl">{style.icon}</span>
                                    <span className="font-bold text-slate-800 text-base">{style.label}</span>
                                    <span className="text-xs bg-white/80 border border-slate-200 px-2 py-0.5 rounded-full font-mono">
                                        confidence: {(verifyResult.confidence * 100).toFixed(0)}%
                                    </span>
                                </div>
                                <p className="text-sm text-slate-700">{verifyResult.summary}</p>
                            </div>
                            <span className="text-xs text-slate-400 whitespace-nowrap">{verifyResult.execution_time_ms} ms</span>
                        </div>

                        {verifyResult.note_found && verifyResult.driver_raw_text && (<div className="bg-white/70 rounded-lg p-3 border border-slate-200">
                                <p className="text-xs font-semibold text-slate-600 mb-1">
                                    🎙️ Co powiedział {verifyResult.driver_name || 'kierowca'}:
                                </p>
                                <p className="text-sm text-slate-800 italic">„{verifyResult.driver_raw_text}"</p>
                            </div>)}

                        {verifyResult.matched_pairs.length > 0 && (<div>
                                <p className="text-xs font-semibold text-slate-600 mb-2">Wynik dopasowania pozycji:</p>
                                <div className="space-y-2">
                                    {verifyResult.matched_pairs.map(function (pair, i) {
                        var verdictColors = {
                            MATCH: 'bg-emerald-100 border-emerald-300 text-emerald-800',
                            NAME_OK_QTY_DIFF: 'bg-amber-100 border-amber-300 text-amber-800',
                            NO_MATCH: 'bg-red-100 border-red-300 text-red-800',
                        };
                        var verdictLabels = {
                            MATCH: '✅ ZGODNY',
                            NAME_OK_QTY_DIFF: '⚠️ NAZWA OK / ILOŚĆ RÓŻNA',
                            NO_MATCH: '❌ BRAK DOPASOWANIA',
                        };
                        return (<div key={i} className={"border rounded-lg p-3 ".concat(verdictColors[pair.verdict])}>
                                                <div className="flex items-start justify-between gap-2 flex-wrap">
                                                    <div className="text-xs space-y-0.5">
                                                        <div>
                                                            <span className="font-semibold">Kierowca: </span>
                                                            {pair.driver_item.name}
                                                            {pair.driver_item.quantity > 0 && (<span className="font-mono ml-1">× {pair.driver_item.quantity} {pair.driver_item.unit}</span>)}
                                                        </div>
                                                        {pair.wz_item.lp !== -1 && (<div>
                                                                <span className="font-semibold">WZ (poz. {pair.wz_item.lp}): </span>
                                                                {pair.wz_item.name}
                                                                <span className="font-mono ml-1">× {pair.wz_item.quantity} {pair.wz_item.unit}</span>
                                                            </div>)}
                                                        <div className="text-[11px] opacity-75 mt-1 italic">{pair.explanation}</div>
                                                    </div>
                                                    <div className="text-right flex flex-col items-end gap-1">
                                                        <span className="text-[10px] font-bold">{verdictLabels[pair.verdict]}</span>
                                                        <span className="text-[10px] font-mono opacity-70">
                                                            sem: {(pair.name_match_score * 100).toFixed(0)}%
                                                            {' · '}
                                                            qty: {pair.quantity_match ? '✓' : '✗'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>);
                    })}
                                </div>
                            </div>)}
                    </div>);
        })()}
        </div>);
}
