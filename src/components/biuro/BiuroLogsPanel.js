// src/components/biuro/BiuroLogsPanel.tsx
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
exports.default = BiuroLogsPanel;
var react_1 = require("react");
function BiuroLogsPanel() {
    var _this = this;
    var _a = (0, react_1.useState)([]), logs = _a[0], setLogs = _a[1];
    var _b = (0, react_1.useState)(false), isLoading = _b[0], setIsLoading = _b[1];
    var _c = (0, react_1.useState)('ALL'), filterLevel = _c[0], setFilterLevel = _c[1];
    var _d = (0, react_1.useState)(null), errorMsg = _d[0], setErrorMsg = _d[1];
    var fetchLogs = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, json, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setIsLoading(true);
                    setErrorMsg(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/logs?limit=150')];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (res.ok && json.success) {
                        setLogs(json.data || []);
                    }
                    else {
                        setErrorMsg(json.error || 'Nie udało się pobrać logów.');
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    setErrorMsg((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd połączenia z API logów.');
                    return [3 /*break*/, 6];
                case 5:
                    setIsLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleClearLogs = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm('Czy na pewno chcesz wyczyścić historię logów Biuro AI?'))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetch('/api/biuro/logs', { method: 'DELETE' })];
                case 2:
                    res = _a.sent();
                    if (res.ok) {
                        setLogs([]);
                    }
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    console.error('Błąd czyszczenia logów:', err_2);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        fetchLogs();
    }, []);
    var filteredLogs = logs.filter(function (log) {
        if (filterLevel === 'ERROR')
            return log.level === 'ERROR';
        if (filterLevel === 'WARN')
            return log.level === 'WARN' || log.level === 'ERROR';
        return true;
    });
    var levelBadge = function (level) {
        switch (level) {
            case 'ERROR':
                return 'bg-red-500/20 text-red-300 border-red-500/40';
            case 'WARN':
                return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
            case 'SUCCESS':
                return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
            default:
                return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
        }
    };
    return (<div className="bg-slate-900 text-slate-100 p-6 rounded-2xl border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">📜</span>
            <h2 className="text-lg font-black text-white tracking-wide">
              Dziennik Zdarzeń & Logi Orkiestracji A2A
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
              Firestore: biuro_logs ({filteredLogs.length})
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Podgląd każdego kroku przetwarzania dokumentów (Router → Worker → Gatekeeper → Moduł 2) wraz z czasem wykonania i ewentualnymi błędami.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-800 rounded-xl p-1 border border-slate-700 text-xs font-bold">
            <button type="button" onClick={function () { return setFilterLevel('ALL'); }} className={"px-2.5 py-1 rounded-lg transition cursor-pointer ".concat(filterLevel === 'ALL' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white')}>
              Wszystkie
            </button>
            <button type="button" onClick={function () { return setFilterLevel('WARN'); }} className={"px-2.5 py-1 rounded-lg transition cursor-pointer ".concat(filterLevel === 'WARN' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white')}>
              Ostrzeżenia & Błędy
            </button>
            <button type="button" onClick={function () { return setFilterLevel('ERROR'); }} className={"px-2.5 py-1 rounded-lg transition cursor-pointer ".concat(filterLevel === 'ERROR' ? 'bg-red-600 text-white' : 'text-slate-300 hover:text-white')}>
              Tylko Błędy
            </button>
          </div>

          <button type="button" onClick={fetchLogs} disabled={isLoading} className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition cursor-pointer disabled:opacity-50">
            {isLoading ? '⏳ Odświeżanie...' : '↻ Odśwież'}
          </button>

          <button type="button" onClick={handleClearLogs} className="px-3.5 py-2 rounded-xl text-xs font-bold bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-500/30 transition cursor-pointer">
            🗑️ Wyczyść
          </button>
        </div>
      </div>

      {errorMsg && (<div className="p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-red-300 text-xs font-mono">
          ❌ {errorMsg}
        </div>)}

      {filteredLogs.length === 0 ? (<div className="text-center py-12 text-slate-400 text-xs font-mono border border-dashed border-slate-800 rounded-xl">
          {isLoading ? 'Ładowanie logów z Firestore...' : 'Brak zapisanych logów. Prześlij dokument WZ, aby zobaczyć ślad wykonania.'}
        </div>) : (<div className="overflow-x-auto max-h-[600px] overflow-y-auto rounded-xl border border-slate-800">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="bg-slate-950 text-slate-400 sticky top-0 z-10 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Czas</th>
                <th className="py-2.5 px-3">Run ID</th>
                <th className="py-2.5 px-3">Plik</th>
                <th className="py-2.5 px-3">Etap</th>
                <th className="py-2.5 px-3">Poziom</th>
                <th className="py-2.5 px-3">Komunikat & Szczegóły</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredLogs.map(function (log, idx) { return (<tr key={log.id || idx} className="hover:bg-slate-800/40 align-top">
                  <td className="py-2 px-3 whitespace-nowrap text-slate-400">
                    {new Date(log.timestamp).toLocaleString('pl-PL')}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-slate-300">
                    {log.run_id}
                  </td>
                  <td className="py-2 px-3 max-w-[180px] truncate text-slate-200" title={log.file_name}>
                    {log.file_name}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap font-bold text-indigo-300">
                    {log.step}
                    {log.duration_ms !== undefined && (<span className="ml-1.5 text-[10px] text-slate-400 font-normal">
                        ({log.duration_ms} ms)
                      </span>)}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className={"px-2 py-0.5 rounded-full text-[10px] font-bold border ".concat(levelBadge(log.level))}>
                      {log.level}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-200 break-words max-w-md">
                    <div>{log.message}</div>
                    {log.details && (<div className="mt-1 text-[11px] text-slate-400 whitespace-pre-wrap bg-slate-950/70 p-2 rounded border border-slate-800">
                        {log.details}
                      </div>)}
                  </td>
                </tr>); })}
            </tbody>
          </table>
        </div>)}
    </div>);
}
