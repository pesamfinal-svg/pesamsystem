// src/components/biuro/BiuroVendorRulesPanel.tsx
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
exports.default = BiuroVendorRulesPanel;
var react_1 = require("react");
var MODE_META = {
    REQUIRE_WZ_REF: {
        label: '📦 WZ na fakturze (wymagane numery WZ)',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    },
    AGGREGATE_WZ_NO_REF: {
        label: '🧮 Zbiorcza do WZ (bez numerów WZ na FV)',
        badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    },
    DIRECT_NO_WZ: {
        label: '🎙️ Zakup bezpośredni (bez WZ)',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    },
    SUBCONTRACTOR_SERVICE: {
        label: '👷 Usługa podwykonawcy (bez WZ)',
        badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    },
};
var EXAMPLES = [
    'CMB wystawia WZ, a później fakturę do WZ i wypisuje numery WZ na fakturze.',
    'Ogrodnik wystawia WZ, a później fakturę zbiorczą nie wyszczególniając numerów WZ, tylko sumuje pozycje z podziałem na budowy.',
    'Orlen — zakupy paliwa bezpośrednio na fakturę, nigdy nie ma dokumentu WZ.',
];
function BiuroVendorRulesPanel() {
    var _this = this;
    var _a = (0, react_1.useState)([]), rules = _a[0], setRules = _a[1];
    var _b = (0, react_1.useState)(true), loading = _b[0], setLoading = _b[1];
    var _c = (0, react_1.useState)(false), saving = _c[0], setSaving = _c[1];
    var _d = (0, react_1.useState)(''), ruleText = _d[0], setRuleText = _d[1];
    var _e = (0, react_1.useState)(''), vendorName = _e[0], setVendorName = _e[1];
    var _f = (0, react_1.useState)(''), vendorNip = _f[0], setVendorNip = _f[1];
    var _g = (0, react_1.useState)(''), wzMode = _g[0], setWzMode = _g[1];
    var _h = (0, react_1.useState)(false), splitBySite = _h[0], setSplitBySite = _h[1];
    var _j = (0, react_1.useState)(null), error = _j[0], setError = _j[1];
    var loadRules = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, json, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setLoading(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/vendor-rules')];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _b.sent();
                    if (json.success && Array.isArray(json.data)) {
                        setRules(json.data);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    _a = _b.sent();
                    setRules([]);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        loadRules();
    }, []);
    var handleSubmit = function (e) { return __awaiter(_this, void 0, void 0, function () {
        var res, json, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    e.preventDefault();
                    if (!ruleText.trim())
                        return [2 /*return*/];
                    setSaving(true);
                    setError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, fetch('/api/biuro/vendor-rules', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                rule_text_pl: ruleText.trim(),
                                vendor_name_pattern: vendorName.trim() || undefined,
                                vendor_nip: vendorNip.trim() || undefined,
                                wz_mode: wzMode || undefined,
                                split_by_site: splitBySite,
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się zapisać reguły.');
                    }
                    setRuleText('');
                    setVendorName('');
                    setVendorNip('');
                    setWzMode('');
                    setSplitBySite(false);
                    return [4 /*yield*/, loadRules()];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 7];
                case 5:
                    err_1 = _a.sent();
                    setError((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd zapisu.');
                    return [3 /*break*/, 7];
                case 6:
                    setSaving(false);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handleDelete = function (id) { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm('Usunąć tę regułę dostawcy?'))
                        return [2 /*return*/];
                    return [4 /*yield*/, fetch("/api/biuro/vendor-rules?id=".concat(encodeURIComponent(id)), { method: 'DELETE' })];
                case 1:
                    _a.sent();
                    return [4 /*yield*/, loadRules()];
                case 2:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    return (<div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <span>🧠</span> Reguły Rozliczania Dostawców (Język Naturalny dla AI)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Opisz zwykłym językiem polskim, jak dany dostawca wystawia WZ i faktury. System automatycznie przekaże tę wiedzę agentom czytającym PDF oraz silnikowi parowania faktur z WZ.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Instrukcja w języku naturalnym *
          </label>
          <textarea rows={3} value={ruleText} onChange={function (e) { return setRuleText(e.target.value); }} placeholder="Np. Ogrodnik wystawia WZ, a później fakturę zbiorczą nie wyszczególniając WZ, tylko sumuje wszystkie pozycje z podziałem na budowy." className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none"/>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="text-[11px] text-slate-500 font-semibold">Przykłady:</span>
            {EXAMPLES.map(function (ex, i) { return (<button key={i} type="button" onClick={function () { return setRuleText(ex); }} className="px-2 py-0.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-[10px] text-slate-600 cursor-pointer transition">
                + {ex.slice(0, 42)}...
              </button>); })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Dostawca (opcjonalnie — AI wykryje)</label>
            <input type="text" value={vendorName} onChange={function (e) { return setVendorName(e.target.value); }} placeholder="np. CMB, OGRODNIK" className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"/>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">NIP (opcjonalnie)</label>
            <input type="text" value={vendorNip} onChange={function (e) { return setVendorNip(e.target.value); }} placeholder="np. 8722410651" className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"/>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Tryb rozliczenia (opcjonalnie)</label>
            <select value={wzMode} onChange={function (e) { return setWzMode(e.target.value); }} className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs">
              <option value="">✨ Wykryj automatycznie z tekstu</option>
              <option value="REQUIRE_WZ_REF">📦 WZ wypisane na fakturze</option>
              <option value="AGGREGATE_WZ_NO_REF">🧮 Zbiorcza do WZ (bez nr WZ)</option>
              <option value="DIRECT_NO_WZ">🎙️ Zakup bezpośredni (bez WZ)</option>
              <option value="SUBCONTRACTOR_SERVICE">👷 Usługa podwykonawcy (bez WZ)</option>
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={splitBySite} onChange={function (e) { return setSplitBySite(e.target.checked); }} className="rounded border-slate-300"/>
              <span>Podział na budowy na FV</span>
            </label>
          </div>
        </div>

        {error && (<div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-semibold">
            ⚠️ {error}
          </div>)}

        <div className="flex justify-end">
          <button type="submit" disabled={saving || !ruleText.trim()} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer transition">
            {saving ? '⏳ Zapisywanie i analiza AI...' : '➕ Zapisz regułę dostawcy'}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        <div className="text-xs font-extrabold text-slate-800">
          Aktywne reguły dostawców ({rules.length})
        </div>
        {loading ? (<p className="text-xs text-slate-400">Ładowanie reguł...</p>) : rules.length === 0 ? (<div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Brak zdefiniowanych reguł. Dodaj pierwszą instrukcję powyżej (np. dla CMB lub Ogrodnika).
          </div>) : (<div className="space-y-2">
            {rules.map(function (r) {
                var meta = MODE_META[r.wz_mode] || MODE_META.AGGREGATE_WZ_NO_REF;
                return (<div key={r.id} className="p-3.5 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-xs text-slate-900 px-2 py-0.5 bg-slate-100 rounded">
                        {r.vendor_name_pattern}
                      </span>
                      {r.vendor_nip && (<span className="font-mono text-[11px] text-slate-500">NIP: {r.vendor_nip}</span>)}
                      <span className={"px-2.5 py-0.5 rounded-full border text-[11px] font-bold ".concat(meta.badgeClass)}>
                        {meta.label}
                      </span>
                      {r.split_by_site && (<span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold">
                          📍 Podział na budowy
                        </span>)}
                    </div>
                    <p className="text-xs text-slate-700">{r.rule_text_pl}</p>
                  </div>

                  {r.id && (<button type="button" onClick={function () { return handleDelete(r.id); }} className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer transition shrink-0">
                      🗑️ Usuń
                    </button>)}
                </div>);
            })}
          </div>)}
      </div>
    </div>);
}
