// src/components/ai/WarehouseChatWidget.tsx
// =============================================================================
// PESAM — Inteligentny Czat Asystenta Magazynowego (Multi-Agent UI)
// Obsługuje: Wykresy (Bar, Pie, Line), Tabele danych, Kafelki KPI, Odpowiedzi AI
// =============================================================================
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
exports.WarehouseChatWidget = WarehouseChatWidget;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var auth_1 = require("firebase/auth");
var chart_js_1 = require("chart.js");
var react_chartjs_2_1 = require("react-chartjs-2");
chart_js_1.Chart.register(chart_js_1.CategoryScale, chart_js_1.LinearScale, chart_js_1.BarElement, chart_js_1.Title, chart_js_1.Tooltip, chart_js_1.Legend, chart_js_1.ArcElement, chart_js_1.PointElement, chart_js_1.LineElement);
var PALETTE = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
    '#8b5cf6', '#ec4899', '#14b8a6', '#f97316',
    '#06b6d4', '#6366f1'
];
function formatText(text) {
    return text
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br/>');
}
// ─── RENDEROWANIE WIDGETÓW (WYKRESY, TABELE, KPI) ───────────────────────────
function MessageWidget(_a) {
    var widget = _a.widget;
    if (widget.type === 'chart' && widget.labels && widget.values) {
        var chartData = {
            labels: widget.labels,
            datasets: [
                {
                    label: widget.datasetLabel || 'Wartość',
                    data: widget.values,
                    backgroundColor: widget.chartType === 'pie'
                        ? PALETTE.slice(0, widget.labels.length)
                        : 'rgba(99, 102, 241, 0.85)',
                    borderColor: widget.chartType === 'pie'
                        ? '#ffffff'
                        : '#4f46e5',
                    borderWidth: 1.5,
                    borderRadius: widget.chartType === 'bar' ? 6 : 0,
                }
            ]
        };
        var chartOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: widget.chartType === 'pie',
                    position: 'bottom',
                    labels: { boxWidth: 12, font: { size: 10 } }
                },
                tooltip: {
                    backgroundColor: '#1e293b',
                    padding: 8,
                    cornerRadius: 6
                }
            },
            scales: widget.chartType !== 'pie' ? {
                x: {
                    grid: { display: false },
                    ticks: { font: { size: 10 }, maxRotation: 45, minRotation: 0 }
                },
                y: {
                    beginAtZero: true,
                    ticks: { font: { size: 10 } },
                    grid: { color: '#f1f5f9' }
                }
            } : undefined
        };
        return (<div className="mt-3 bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
                <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>📊</span>
                        <span>{widget.title}</span>
                    </span>
                    <span className="text-[10px] uppercase font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                        {widget.chartType}
                    </span>
                </div>
                <div className="w-full h-56">
                    {widget.chartType === 'bar' && <react_chartjs_2_1.Bar data={chartData} options={chartOptions}/>}
                    {widget.chartType === 'pie' && <react_chartjs_2_1.Pie data={chartData} options={chartOptions}/>}
                    {widget.chartType === 'line' && <react_chartjs_2_1.Line data={chartData} options={chartOptions}/>}
                </div>
            </div>);
    }
    if (widget.type === 'table' && widget.columns && widget.rows) {
        return (<div className="mt-3 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>📋</span>
                        <span>{widget.title}</span>
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">
                        {widget.rows.length} wierszy
                    </span>
                </div>
                <div className="overflow-x-auto max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100/70 sticky top-0 border-b border-slate-200">
                            <tr>
                                {widget.columns.map(function (col, idx) { return (<th key={idx} className="px-2.5 py-1.5 font-bold text-slate-700 whitespace-nowrap">
                                        {col}
                                    </th>); })}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {widget.rows.map(function (row, rIdx) { return (<tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/50 hover:bg-slate-50'}>
                                    {row.map(function (cell, cIdx) { return (<td key={cIdx} className="px-2.5 py-1 text-slate-700 whitespace-nowrap">
                                            {String(cell)}
                                        </td>); })}
                                </tr>); })}
                        </tbody>
                    </table>
                </div>
            </div>);
    }
    if (widget.type === 'kpi' && widget.metrics) {
        return (<div className="mt-3 grid grid-cols-2 gap-2">
                {widget.metrics.map(function (m, idx) { return (<div key={idx} className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
                        <div className="text-[11px] text-slate-500 font-medium truncate">{m.label}</div>
                        <div className="text-base font-black text-slate-900 mt-0.5">{m.value}</div>
                    </div>); })}
            </div>);
    }
    return null;
}
var STARTER_CHIPS = [
    { label: '📊 Słupki: Co mamy za dużo?', question: 'Pokaż na wykresie słupkowym podsumowanie ilości resztek w magazynie wg kategorii — co mamy w nadmiarze?' },
    { label: '⚠️ Resztki bez ruchu >30 dni', question: 'Wyszukaj pozycje resztek, które nie miały żadnego ruchu od ponad 30 dni. Przygotuj tabelę z ilościami i strefami.' },
    { label: '🚗 Koszty napraw floty', question: 'Przedstaw zestawienie kosztów napraw samochodów w tym roku na wykresie kołowym lub słupkowym z podziałem na pojazdy.' },
    { label: '🧪 Chemia, pianki i kleje', question: 'Ile mamy obecnie na magazynie pianek montażowych, silikonów i klejów? Pokaż porównanie na wykresie.' },
];
function WarehouseChatWidget(_a) {
    var _this = this;
    var isOpen = _a.isOpen, onClose = _a.onClose;
    var user = (0, AuthContext_1.useAuth)().user;
    var _b = (0, react_1.useState)([]), messages = _b[0], setMessages = _b[1];
    var _c = (0, react_1.useState)(''), input = _c[0], setInput = _c[1];
    var _d = (0, react_1.useState)(false), isLoading = _d[0], setIsLoading = _d[1];
    var messagesEndRef = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(function () {
        if (isOpen) {
            setTimeout(function () { var _a; return (_a = messagesEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: 'smooth' }); }, 100);
        }
    }, [messages, isOpen]);
    var sendMessage = function (content) { return __awaiter(_this, void 0, void 0, function () {
        var userMessage, newHistory, firebaseAuth, token, res, text, errData, errorObj, data_1, err_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!content.trim() || isLoading)
                        return [2 /*return*/];
                    userMessage = { role: 'user', content: content.trim() };
                    newHistory = __spreadArray(__spreadArray([], messages, true), [userMessage], false);
                    setMessages(newHistory);
                    setInput('');
                    setIsLoading(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 7, 8, 9]);
                    firebaseAuth = (0, auth_1.getAuth)();
                    return [4 /*yield*/, ((_a = firebaseAuth.currentUser) === null || _a === void 0 ? void 0 : _a.getIdToken())];
                case 2:
                    token = _b.sent();
                    if (!token)
                        throw new Error('Brak tokenu sesji użytkownika');
                    return [4 /*yield*/, fetch('/api/ai-warehouse-agent', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': "Bearer ".concat(token)
                            },
                            body: JSON.stringify({
                                messages: newHistory.map(function (m) { return ({ role: m.role, content: m.content }); }),
                                userId: user === null || user === void 0 ? void 0 : user.uid
                            })
                        })];
                case 3:
                    res = _b.sent();
                    if (!!res.ok) return [3 /*break*/, 5];
                    return [4 /*yield*/, res.text()];
                case 4:
                    text = _b.sent();
                    errData = {};
                    try {
                        errData = JSON.parse(text);
                    }
                    catch (_c) {
                        errData = { error: text || "B\u0142\u0105d serwera (HTTP ".concat(res.status, ")") };
                    }
                    errorObj = new Error(errData.detail ? "".concat(errData.error || 'Błąd', ": ").concat(errData.detail) : (errData.error || "B\u0142\u0105d serwera (HTTP ".concat(res.status, ")")));
                    errorObj.logs = Array.isArray(errData.logs) ? errData.logs : [];
                    throw errorObj;
                case 5: return [4 /*yield*/, res.json()];
                case 6:
                    data_1 = _b.sent();
                    setMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        {
                            role: 'assistant',
                            content: data_1.reply,
                            widget: data_1.widget,
                            toolUsed: data_1.toolUsed,
                            pythonExecuted: data_1.pythonExecuted,
                            dataUsed: data_1.dataUsed,
                            logs: data_1.logs || []
                        }
                    ], false); });
                    return [3 /*break*/, 9];
                case 7:
                    err_1 = _b.sent();
                    setMessages(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        {
                            role: 'assistant',
                            content: "\u274C Wyst\u0105pi\u0142 b\u0142\u0105d: ".concat((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Nieznany błąd zapytania.'),
                            logs: (err_1 === null || err_1 === void 0 ? void 0 : err_1.logs) || []
                        }
                    ], false); });
                    return [3 /*break*/, 9];
                case 8:
                    setIsLoading(false);
                    return [7 /*endfinally*/];
                case 9: return [2 /*return*/];
            }
        });
    }); };
    var handleKeyDown = function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage(input);
        }
    };
    return (<>
            {isOpen && (<div className="fixed inset-0 bg-black/30 z-40 transition-opacity backdrop-blur-xs" onClick={onClose}/>)}

            <div className={"fixed top-0 right-0 h-screen w-full sm:w-[520px] bg-slate-50 shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-in-out border-l border-slate-200 ".concat(isOpen ? 'translate-x-0' : 'translate-x-full')}>

                {/* Nagłówek panelu */}
                <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between flex-shrink-0 shadow-md">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-lg shadow-inner">
                            🤖
                        </div>
                        <div>
                            <div className="font-bold text-sm tracking-wide flex items-center gap-2">
                                Asystent Magazynowy PESAM
                                <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold">
                                    v6.0 AI
                                </span>
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <span>Multi-Agent Orchestrator</span>
                                <span>•</span>
                                <span className="text-indigo-300">Python Sandbox</span>
                            </div>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center text-lg" title="Zamknij asystenta">
                        ✕
                    </button>
                </div>

                {/* Lista wiadomości */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.length === 0 && (<div className="space-y-4 pt-4">
                            <div className="text-center bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                                <div className="text-3xl mb-2">📊</div>
                                <h3 className="font-bold text-slate-800 text-sm">Witaj w inteligentnym czacie PESAM</h3>
                                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                                    Zadawaj pytania w języku naturalnym. Zespół agentów przeszuka bazę Firestore, uruchomi obliczenia w Pythonie i wygeneruje wykresy w czasie rzeczywistym.
                                </p>
                            </div>

                            <div>
                                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">
                                    Przykładowe zapytania analityczne:
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                    {STARTER_CHIPS.map(function (chip) { return (<button key={chip.label} onClick={function () { return sendMessage(chip.question); }} className="text-left px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 hover:bg-violet-50 hover:border-violet-300 transition shadow-xs flex items-center justify-between group">
                                            <span className="font-semibold text-slate-800 group-hover:text-violet-700">{chip.label}</span>
                                            <span className="text-slate-300 group-hover:text-violet-500 text-sm">→</span>
                                        </button>); })}
                                </div>
                            </div>
                        </div>)}

                    {messages.map(function (msg, idx) { return (<div key={idx} className={"flex ".concat(msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                            <div className={"max-w-[92%] rounded-2xl px-4 py-3 text-sm shadow-xs ".concat(msg.role === 'user'
                ? 'bg-indigo-600 text-white rounded-br-xs'
                : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs')}>

                                {/* Treść tekstowa */}
                                <div className="leading-relaxed" dangerouslySetInnerHTML={{ __html: formatText(msg.content) }}/>

                                {/* Widget graficzny jeśli dostępny */}
                                {msg.widget && <MessageWidget widget={msg.widget}/>}

                                {/* Odznaka weryfikacji i źródła danych */}
                                {msg.role === 'assistant' && Boolean(msg.toolUsed || msg.pythonExecuted || (msg.dataUsed && msg.dataUsed.length > 0)) && (<div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                                        {msg.toolUsed && (<span className={"inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded border ".concat(msg.toolUsed.isNew
                        ? 'text-amber-700 bg-amber-50 border-amber-200'
                        : 'text-indigo-700 bg-indigo-50 border-indigo-200')}>
                                                <span>{msg.toolUsed.isNew ? '🎓 Nowy tool:' : '⚡ Gotowy tool:'}</span>
                                                <span className="font-bold">{msg.toolUsed.name}</span>
                                            </span>)}
                                        {msg.pythonExecuted && (<span className="inline-flex items-center gap-1 font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                                                <span>🐍</span>
                                                <span>Python Sandbox</span>
                                            </span>)}
                                        {msg.dataUsed && msg.dataUsed.length > 0 && (<span className="text-slate-400">
                                                Źródło: {msg.dataUsed.join(', ')}
                                            </span>)}
                                    </div>)}

                                {/* Podgląd procesu AI & Logi kroków */}
                                {msg.role === 'assistant' && msg.logs && msg.logs.length > 0 && (<details className="mt-2.5 pt-2 border-t border-slate-100 group/logs">
                                        <summary className="cursor-pointer select-none text-[11px] font-semibold text-slate-500 hover:text-indigo-600 flex items-center justify-between transition py-0.5">
                                            <span className="flex items-center gap-1.5">
                                                <span className="text-[10px] group-open/logs:rotate-90 transition-transform duration-150 inline-block">▶</span>
                                                <span>⚙️ Podgląd procesu AI & Logi ({msg.logs.length})</span>
                                            </span>
                                            <span className="text-[10px] text-slate-400 group-open/logs:hidden">Rozwiń ▾</span>
                                        </summary>
                                        <div className="mt-2 p-2.5 bg-slate-950 text-slate-200 rounded-xl font-mono text-[10.5px] leading-relaxed max-h-72 overflow-y-auto space-y-1.5 border border-slate-800 shadow-inner">
                                            {msg.logs.map(function (log, lIdx) {
                    var tag = '';
                    var badgeColor = 'text-slate-300';
                    var badgeBg = 'bg-slate-800/70 border-slate-700/60';
                    var cleanText = log;
                    if (log.startsWith('[Użytkownik]')) {
                        tag = '👤 USER';
                        badgeColor = 'text-sky-300';
                        badgeBg = 'bg-sky-950/60 border-sky-800/60';
                        cleanText = log.replace('[Użytkownik]', '').trim();
                    }
                    else if (log.includes('Mózg') || log.includes('Orchestrator')) {
                        tag = '🧠 MÓZG';
                        badgeColor = 'text-purple-300';
                        badgeBg = 'bg-purple-950/60 border-purple-800/60';
                        cleanText = log.replace(/\[Mózg:?[^\]]*\]/, '').trim();
                    }
                    else if (log.includes('Live Schema') || log.includes('Introspection') || log.includes('Schemat')) {
                        tag = '🔍 SCHEMAT';
                        badgeColor = 'text-blue-300';
                        badgeBg = 'bg-blue-950/60 border-blue-800/60';
                        cleanText = log.replace(/\[Live Schema\]|\[Introspection\]/, '').trim();
                    }
                    else if (log.includes('Inżynier Danych') || log.includes('Firestore')) {
                        tag = '🗄️ BAZA';
                        badgeColor = 'text-amber-300';
                        badgeBg = 'bg-amber-950/60 border-amber-800/60';
                        cleanText = log.replace(/\[Inżynier Danych[^\]]*\]|\[Firestore\]/, '').trim();
                    }
                    else if (log.includes('Matematyk') || log.includes('Python')) {
                        tag = '🐍 PYTHON';
                        badgeColor = 'text-emerald-300';
                        badgeBg = 'bg-emerald-950/60 border-emerald-800/60';
                        cleanText = log.replace(/\[Matematyk[^\]]*\]/, '').trim();
                    }
                    else if (log.includes('ai_tools')) {
                        tag = '💾 TOOL';
                        badgeColor = 'text-pink-300';
                        badgeBg = 'bg-pink-950/60 border-pink-800/60';
                        cleanText = log.replace(/\[ai_tools\]/, '').trim();
                    }
                    else if (log.includes('Prezenter')) {
                        tag = '🎨 UI';
                        badgeColor = 'text-cyan-300';
                        badgeBg = 'bg-cyan-950/60 border-cyan-800/60';
                        cleanText = log.replace(/\[Prezenter UI[^\]]*\]/, '').trim();
                    }
                    return (<div key={lIdx} className="break-words border-b border-slate-900/80 pb-1.5 last:border-b-0 flex items-start gap-1.5">
                                                        {tag && (<span className={"text-[9px] font-bold px-1.5 py-0.2 rounded border flex-shrink-0 ".concat(badgeBg, " ").concat(badgeColor)}>
                                                                {tag}
                                                            </span>)}
                                                        <span className={badgeColor}>
                                                            {cleanText || log}
                                                        </span>
                                                    </div>);
                })}
                                        </div>
                                    </details>)}
                            </div>
                        </div>); })}

                    {/* Animacja analizy danych */}
                    {isLoading && (<div className="flex justify-start">
                            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-xs px-4 py-3 shadow-xs">
                                <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}/>
                                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}/>
                                    <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}/>
                                    <span className="text-xs text-slate-500 font-medium ml-1">
                                        Orchestrator: Pobieranie danych & Obliczenia Python...
                                    </span>
                                </div>
                            </div>
                        </div>)}

                    <div ref={messagesEndRef}/>
                </div>

                {/* Pole wprowadzania zapytania */}
                <div className="p-3.5 bg-white border-t border-slate-200 flex-shrink-0">
                    <div className="flex gap-2 items-end">
                        <textarea value={input} onChange={function (e) { return setInput(e.target.value); }} onKeyDown={handleKeyDown} placeholder="Zadaj pytanie (np. Pokaż wykres słupkowy resztek w strefach...)" rows={2} disabled={isLoading} className="flex-1 resize-none px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none disabled:bg-slate-50 disabled:text-slate-400"/>
                        <button onClick={function () { return sendMessage(input); }} disabled={isLoading || !input.trim()} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-bold text-sm transition flex-shrink-0 self-end mb-0.5 shadow-sm">
                            {isLoading ? '⏳' : 'Wyślij'}
                        </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5 px-1">
                        <span>Enter = wyślij, Shift+Enter = nowa linia</span>
                        <span>PESAM Live Intelligence</span>
                    </div>
                </div>
            </div>
        </>);
}
