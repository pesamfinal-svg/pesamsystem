// src/components/biuro/BiuroSettingsPanel.tsx
'use client';
"use strict";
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
exports.default = BiuroSettingsPanel;
var react_1 = require("react");
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
function BiuroSettingsPanel(_a) {
    var _this = this;
    var _b, _c;
    var onPolicyUpdated = _a.onPolicyUpdated;
    var _d = (0, react_1.useState)(matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY), policy = _d[0], setPolicy = _d[1];
    var _e = (0, react_1.useState)(false), isSaving = _e[0], setIsSaving = _e[1];
    var _f = (0, react_1.useState)(null), saveMessage = _f[0], setSaveMessage = _f[1];
    // Stan symulatora na żywo (Live Simulator)
    var _g = (0, react_1.useState)(250.0), simWzNet = _g[0], setSimWzNet = _g[1];
    var _h = (0, react_1.useState)(true), simHasAudio = _h[0], setSimHasAudio = _h[1];
    var _j = (0, react_1.useState)(7), simDeclaredRows = _j[0], setSimDeclaredRows = _j[1];
    var _k = (0, react_1.useState)(8), simActualRows = _k[0], setSimActualRows = _k[1];
    var _l = (0, react_1.useState)(true), simAnchorMatched = _l[0], setSimAnchorMatched = _l[1];
    // Załadowanie aktualnej polityki z API
    (0, react_1.useEffect)(function () {
        var fetchPolicy = function () { return __awaiter(_this, void 0, void 0, function () {
            var res, text, json, err_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 3, , 4]);
                        return [4 /*yield*/, fetch('/api/biuro/matching-policy')];
                    case 1:
                        res = _a.sent();
                        return [4 /*yield*/, res.text()];
                    case 2:
                        text = _a.sent();
                        if (text.startsWith('{')) {
                            json = JSON.parse(text);
                            if (json.success && json.data) {
                                setPolicy(json.data);
                            }
                        }
                        return [3 /*break*/, 4];
                    case 3:
                        err_1 = _a.sent();
                        console.warn('Używam domyślnej polityki lokalnej:', err_1);
                        return [3 /*break*/, 4];
                    case 4: return [2 /*return*/];
                }
            });
        }); };
        fetchPolicy();
    }, []);
    // Zapis do Firestore
    var handleSavePolicy = function () { return __awaiter(_this, void 0, void 0, function () {
        var controller, timeoutId, res, text, json, updatedPolicy, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsSaving(true);
                    setSaveMessage(null);
                    controller = new AbortController();
                    timeoutId = setTimeout(function () { return controller.abort(); }, 15000);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/matching-policy', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(policy),
                            signal: controller.signal,
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.text()];
                case 3:
                    text = _a.sent();
                    json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch (_b) {
                        // fallback
                    }
                    if (res.ok && json && json.success) {
                        updatedPolicy = json.data || policy;
                        setPolicy(updatedPolicy);
                        setSaveMessage({ text: '✅ Ustawienia i reguły tolerancji zostały trwale zapisane w Firestore.', type: 'success' });
                        if (onPolicyUpdated)
                            onPolicyUpdated(updatedPolicy);
                    }
                    else {
                        setSaveMessage({
                            text: "\u274C B\u0142\u0105d zapisu ustawie\u0144: ".concat((json === null || json === void 0 ? void 0 : json.error) || res.statusText || 'Nieznany błąd serwera'),
                            type: 'error',
                        });
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _a.sent();
                    if ((err_2 === null || err_2 === void 0 ? void 0 : err_2.name) === 'AbortError') {
                        setSaveMessage({
                            text: '❌ Przekroczono czas oczekiwania na zapis ustawień (timeout).',
                            type: 'error',
                        });
                    }
                    else {
                        setSaveMessage({
                            text: "\u274C B\u0142\u0105d po\u0142\u0105czenia podczas zapisu: ".concat((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Sprawdź sieć lub logi serwera.'),
                            type: 'error',
                        });
                    }
                    return [3 /*break*/, 6];
                case 5:
                    clearTimeout(timeoutId);
                    setIsSaving(false);
                    setTimeout(function () { return setSaveMessage(null); }, 6000);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    // Przywrócenie domyślnych
    var handleResetDefaults = function () {
        setPolicy(matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY);
        setSaveMessage({ text: 'Przywrócono fabryczne wytyczne PESAM. Kliknij Zapisz, aby utrwalić.', type: 'success' });
    };
    // Obliczenie symulacji na żywo
    var evaluateSimulation = function () {
        var _a, _b;
        var noAudioLimit = (_a = policy.voice_rules.auto_approve_without_driver_note_below_pln) !== null && _a !== void 0 ? _a : 300.0;
        var maxDiscrepancy = (_b = policy.voice_rules.max_row_count_discrepancy) !== null && _b !== void 0 ? _b : 1;
        // Przypadek 1: Brak nagrania kierowcy
        if (!simHasAudio) {
            if (!policy.voice_rules.require_driver_note_for_auto_approve) {
                return {
                    verdict: 'AUTO_RECONCILED',
                    statusText: '✅ ZATWIERDZENIE AUTOMATYCZNE',
                    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                    explanation: 'W ustawieniach wyłączono wymóg notatki głosowej kierowcy. Dokument WZ zostaje automatycznie zatwierdzony.',
                };
            }
            if (simWzNet <= noAudioLimit) {
                return {
                    verdict: 'AUTO_RECONCILED',
                    statusText: '✅ ZATWIERDZENIE AUTOMATYCZNE',
                    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                    explanation: "Kwota WZ (".concat(simWzNet.toFixed(2), " z\u0142) nie przekracza zdefiniowanego limitu ").concat(noAudioLimit.toFixed(2), " z\u0142. Dokument zostaje przyj\u0119ty i rozliczony z automatu bez nagrania kierowcy."),
                };
            }
            else {
                return {
                    verdict: 'PENDING_HITL_VOICE',
                    statusText: '⚠️ BLOKADA DO WERYFIKACJI (HITL)',
                    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
                    explanation: "Kwota WZ (".concat(simWzNet.toFixed(2), " z\u0142) przekracza pr\u00F3g ").concat(noAudioLimit.toFixed(2), " z\u0142, a brakuje nagrania kierowcy. System wymaga r\u0119cznego potwierdzenia odbioru przez kierownika budowy."),
                };
            }
        }
        // Przypadek 2: Jest nagranie kierowcy
        var diff = Math.abs(simActualRows - simDeclaredRows);
        var rowsOk = diff <= maxDiscrepancy;
        if (!rowsOk) {
            return {
                verdict: 'PENDING_HITL_VOICE',
                statusText: '⚠️ BŁĄD SUMY WIERSZY (HITL)',
                badgeClass: 'bg-red-100 text-red-800 border-red-300',
                explanation: "R\u00F3\u017Cnica wierszy wynosi ".concat(diff, " (kierowca poda\u0142 ").concat(simDeclaredRows, ", na kwicie jest ").concat(simActualRows, "). Przekroczono dozwolony margines tolerancji (maks. \u00B1").concat(maxDiscrepancy, " wierszy)."),
            };
        }
        if (!simAnchorMatched && policy.voice_rules.require_anchor_match) {
            return {
                verdict: 'PENDING_HITL_VOICE',
                statusText: '⚠️ ROZBIEŻNOŚĆ KOTWICY (HITL)',
                badgeClass: 'bg-red-100 text-red-800 border-red-300',
                explanation: 'Kierowca zgłosił towar główny, którego brakuje na kwicie WZ lub ilość nie zgadza się w tolerancji.',
            };
        }
        return {
            verdict: 'AUTO_RECONCILED',
            statusText: '✅ ZATWIERDZENIE AUTOMATYCZNE',
            badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
            explanation: "Meldunek poprawny. R\u00F3\u017Cnica ".concat(diff, " wierszy mie\u015Bci si\u0119 w tolerancji \u00B1").concat(maxDiscrepancy, ". Towar kotwicz\u0105cy potwierdzony. Dokument wchodzi prosto na stan budowy."),
        };
    };
    var simResult = evaluateSimulation();
    return (<div className="space-y-6">
      {/* Nagłówek zakładki */}
      <div className="bg-slate-900 text-slate-100 p-6 rounded-2xl border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">⚙️</span>
              <h2 className="text-lg font-black text-white tracking-wide">
                Konfiguracja Reguł Decyzyjnych & Tolerancji Biuro AI
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Firestore: settings/biuro_matching_policy
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl">
              Zarządzaj twardymi zasadami automatyzacji. Ustal progi kwotowe dla WZ bez nagrania kierowcy,
              dopuszczalny błąd w zliczaniu pozycji przez kierowców oraz tolerancje cenowe dla faktur KSeF.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button type="button" onClick={handleResetDefaults} className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition cursor-pointer border border-slate-700">
              ↺ Przywróć Domyślne
            </button>
            <button type="button" onClick={handleSavePolicy} disabled={isSaving} className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-950/40 transition cursor-pointer flex items-center gap-2 disabled:opacity-50">
              {isSaving ? (<>
                  <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin"/>
                  <span>Zapisywanie...</span>
                </>) : (<>
                  <span>💾</span>
                  <span>Zapisz Ustawienia</span>
                </>)}
            </button>
          </div>
        </div>

        {saveMessage && (<div className={"p-3 rounded-xl text-xs font-mono flex items-center gap-2 border ".concat(saveMessage.type === 'error'
                ? 'bg-red-950/80 border-red-500/50 text-red-300'
                : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300')}>
            <span>{saveMessage.text}</span>
          </div>)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lewa kolumna: Formularz ustawień (2/3 szerokości) */}
        <div className="lg:col-span-2 space-y-6">
          {/* SEKCJA 1: MELDUNEK KIEROWCY I PROGI KWOTOWE */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <span>🎙️</span> 1. Reguły Weryfikacji Głosu Kierowcy & Kwoty WZ
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Konfiguruj, kiedy dokument WZ przechodzi automatycznie do rozliczeń, a kiedy wymaga potwierdzenia człowieka.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              {/* Reguła 0: Czy notatka głosowa jest w ogóle wymagana */}
              <div className="p-4 bg-indigo-50/70 rounded-xl border border-indigo-200 flex items-center justify-between gap-4">
                <div>
                  <label className="font-bold text-indigo-950 text-xs block">
                    Wymagaj potwierdzenia w notatce głosowej kierowcy do automatycznej akceptacji WZ
                  </label>
                  <span className="text-[11px] text-indigo-800/80">
                    Jeśli włączone: brak nagrania powyżej limitu kwotowego blokuje WZ do akceptacji przez człowieka. Jeśli wyłączone: WZ bez nagrania przechodzą z automatu.
                  </span>
                </div>
                <input type="checkbox" checked={(_b = policy.voice_rules.require_driver_note_for_auto_approve) !== null && _b !== void 0 ? _b : true} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { require_driver_note_for_auto_approve: e.target.checked }) })); }} className="w-5 h-5 accent-indigo-600 rounded cursor-pointer shrink-0"/>
              </div>

              {/* Reguła 1: Próg kwotowy bez nagrania */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Maksymalna kwota WZ auto-zatwierdzana bez głosu kierowcy (PLN netto)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Jeśli kierowca nie nagrał meldunku, a kwota WZ nie przekracza tej wartości, WZ jest zatwierdzana z automatu.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="50" min="0" max="10000" value={policy.voice_rules.auto_approve_without_driver_note_below_pln} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { auto_approve_without_driver_note_below_pln: parseFloat(e.target.value) || 0 }) })); }} className="w-28 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">PLN</span>
                  </div>
                </div>
              </div>

              {/* Reguła 1b: Okno czasowe dopasowania nagrań kierowców */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Okno czasowe dopasowania nagrań kierowców (± dni od daty WZ / faktury)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      System szuka nagrań kierowców wyłącznie w tym zakresie dni wokół daty WZ, dostawy lub faktury (domyślnie ±2 dni).
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="1" min="0" max="14" value={(_c = policy.voice_rules.driver_note_date_window_days) !== null && _c !== void 0 ? _c : 2} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { driver_note_date_window_days: Math.max(0, parseInt(e.target.value, 10) || 0) }) })); }} className="w-20 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">dni</span>
                  </div>
                </div>
              </div>

              {/* Reguła 2: Dopuszczalna różnica wierszy (Tolerancja Checksum) */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Dopuszczalna różnica w liczbie pozycji (Checksum Tolerance)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      O ile pozycji kierowca może się pomylić w meldunku (np. zapomnieć policzyć wkręty czy taśmę), aby WZ nadal weszła z automatu.
                    </span>
                  </div>
                  <select value={policy.voice_rules.max_row_count_discrepancy} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { max_row_count_discrepancy: parseInt(e.target.value, 10) }) })); }} className="w-36 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-bold">
                    <option value={0}>0 (Ścisła równość)</option>
                    <option value={1}>±1 wiersz</option>
                    <option value={2}>±2 wiersze</option>
                    <option value={3}>±3 wiersze</option>
                    <option value={5}>±5 wierszy</option>
                  </select>
                </div>
              </div>

              {/* Reguła 3: Brak podania liczby pozycji */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <label className="font-bold text-slate-800 text-xs block">
                    Zezwalaj na brak podania liczby pozycji w nagraniu
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Kierowca powiedział tylko: <i>„CMB na Kielce, wziąłem 6 płyt OSB”</i> (nie podał sumy wierszy). Czy akceptować, jeśli towar główny się zgadza?
                  </span>
                </div>
                <input type="checkbox" checked={policy.voice_rules.allow_missing_row_count_declaration} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { allow_missing_row_count_declaration: e.target.checked }) })); }} className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"/>
              </div>

              {/* Reguła 4: Tolerancja ilościowa towaru kotwiczącego */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Tolerancja ilościowa towaru kotwiczącego (Anchor Quantity Margin)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Dopuszczalny margines odchyłki ilości towaru głównego (np. kierowca podał 100 mb, na WZ jest 98 mb).
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="1" min="0" max="20" value={policy.voice_rules.anchor_quantity_tolerance_pct} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { anchor_quantity_tolerance_pct: parseFloat(e.target.value) || 0 }) })); }} className="w-20 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">%</span>
                  </div>
                </div>
              </div>

              {/* Reguła 5: Próg drobnicy montażowej */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Próg drobnicy montażowej (Low Value Threshold)
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Pozycje poniżej tej kwoty (np. taśmy, wiertła, kołki) są traktowane jako drobnica i nie blokują odbioru.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="10" min="0" max="500" value={policy.voice_rules.low_value_item_threshold_pln} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { voice_rules: __assign(__assign({}, policy.voice_rules), { low_value_item_threshold_pln: parseFloat(e.target.value) || 0 }) })); }} className="w-24 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">PLN</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SEKCJA 2: REGUŁY KSEF & ROZBIEŻNOŚCI CENOWYCH */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <span>🔍</span> 2. Reguły Parowania Faktur Zbiorczych KSeF
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Określ progi tolerancji dla cichych podwyżek cen hurtowni oraz zasady akceptacji rabatów.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              {/* Maksymalna podwyżka ceny hurtowni */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Maksymalna dopuszczalna podwyżka ceny hurtowni w KSeF
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Podwyżka do tej wartości przechodzi z logiem audytowym. Powyżej tego progu faktura jest blokowana i kierowana do panelu HITL.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="0.5" min="0" max="30" value={policy.ksef_reconciliation_rules.max_price_variance_pct} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { ksef_reconciliation_rules: __assign(__assign({}, policy.ksef_reconciliation_rules), { max_price_variance_pct: parseFloat(e.target.value) || 0 }) })); }} className="w-20 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">%</span>
                  </div>
                </div>
              </div>

              {/* Auto akceptacja rabatów */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <label className="font-bold text-slate-800 text-xs block">
                    Automatycznie zatwierdzaj ceny niższe niż na WZ (rabaty hurtowni)
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Gdy cena na fakturze KSeF jest korzystniejsza niż na papierowym kwicie WZ, nie pytaj człowieka – akceptuj natychmiast.
                  </span>
                </div>
                <input type="checkbox" checked={policy.ksef_reconciliation_rules.auto_approve_discounts} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { ksef_reconciliation_rules: __assign(__assign({}, policy.ksef_reconciliation_rules), { auto_approve_discounts: e.target.checked }) })); }} className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"/>
              </div>

              {/* Próg eskalacji do Zarządu */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs block">
                      Wymóg akceptacji Dyrektora/Zarządu powyżej kwoty
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Rozbieżności finansowe powyżej tej kwoty wymagają autoryzacji zarządczej.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="number" step="500" min="500" max="100000" value={policy.approvals.require_director_above_pln} onChange={function (e) { return setPolicy(__assign(__assign({}, policy), { approvals: __assign(__assign({}, policy.approvals), { require_director_above_pln: parseFloat(e.target.value) || 0 }) })); }} className="w-28 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-right"/>
                    <span className="font-bold text-slate-700">PLN</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Prawa kolumna: Interaktywny Symulator Decyzyjny (Live Tester) */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-slate-900 to-indigo-950 p-6 rounded-2xl border border-indigo-500/30 text-white shadow-xl space-y-5 sticky top-6">
            <div className="border-b border-indigo-500/20 pb-3">
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-300 block font-bold">
                Interaktywny Tester
              </span>
              <h3 className="font-black text-base text-white flex items-center gap-2 mt-0.5">
                <span>🧪</span> Symulator Decyzji Automatu
              </h3>
              <p className="text-[11px] text-slate-300 mt-1">
                Zmieniaj parametry po lewej stronie lub w formularzu poniżej, aby na żywo zobaczyć jak zadziała automat PESAM.
              </p>
            </div>

            {/* Kontrolki symulacji */}
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Wartość netto dokumentu WZ:
                </label>
                <div className="flex items-center gap-2">
                  <input type="range" min="50" max="1500" step="25" value={simWzNet} onChange={function (e) { return setSimWzNet(parseFloat(e.target.value)); }} className="flex-1 accent-indigo-400 cursor-pointer"/>
                  <span className="font-mono font-bold text-indigo-300 w-20 text-right">
                    {simWzNet.toFixed(0)} zł
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-[11px] font-bold">Czy kierowca nagrał notatkę?</span>
                <input type="checkbox" checked={simHasAudio} onChange={function (e) { return setSimHasAudio(e.target.checked); }} className="w-4 h-4 accent-indigo-400 cursor-pointer"/>
              </div>

              {simHasAudio && (<>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 bg-slate-800/80 rounded-xl border border-slate-700">
                      <span className="text-[10px] text-slate-400 block">Kierowca zgłosił:</span>
                      <input type="number" min="1" max="30" value={simDeclaredRows} onChange={function (e) { return setSimDeclaredRows(parseInt(e.target.value, 10) || 1); }} className="w-full bg-slate-900 border border-slate-600 rounded px-2 py-1 text-white font-mono font-bold mt-1 text-center"/>
                      <span className="text-[9px] text-slate-400 block text-center mt-0.5">pozycji</span>
                    </div>

                    <div className="p-2.5 bg-slate-800/80 rounded-xl border border-slate-700">
                      <span className="text-[10px] text-slate-400 block">Na kwicie WZ jest:</span>
                      <input type="number" min="1" max="30" value={simActualRows} onChange={function (e) { return setSimActualRows(parseInt(e.target.value, 10) || 1); }} className="w-full bg-slate-900 border border-slate-600 rounded px-2 py-1 text-white font-mono font-bold mt-1 text-center"/>
                      <span className="text-[9px] text-slate-400 block text-center mt-0.5">pozycji</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-slate-800/80 rounded-xl border border-slate-700">
                    <span className="text-[11px] font-bold">Towar kotwiczący (płyty) zgodny:</span>
                    <input type="checkbox" checked={simAnchorMatched} onChange={function (e) { return setSimAnchorMatched(e.target.checked); }} className="w-4 h-4 accent-indigo-400 cursor-pointer"/>
                  </div>
                </>)}
            </div>

            {/* Wynik symulatora */}
            <div className="p-4 bg-slate-950/90 rounded-xl border border-indigo-500/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                  Werdykt Mózgu PESAM na Żywo:
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  <b>{simResult.verdict}</b>
                </span>
              </div>
              <div>
                <span className={"inline-block px-2.5 py-1 rounded-lg text-xs font-bold border font-mono ".concat(simResult.badgeClass)}>
                  {simResult.statusText}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                {simResult.explanation}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>);
}
