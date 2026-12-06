// src/app/dashboard/vehicles/reports/page.tsx
// =============================================================================
// PESAM Fleet Reports — v5.0 (Server-First Data)
//
// ZMIANY vs v4.0:
//   • Usunięte: localGetAllVehicles, localGetAllRepairs, usePesamSync (zbędne)
//   • handleAskAI wysyła TYLKO { question, currentHistory } — zero danych flotowych
//   • Serwer (Agent 0 + Firestore Admin) sam pobiera co potrzeba
//   • Brak wskaźnika synchronizacji (dane nie są już pobierane do przeglądarki dla AI)
// =============================================================================
"use client";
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
exports.default = FleetReportsHub;
var react_1 = require("react");
var link_1 = require("next/link");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var chart_js_1 = require("chart.js");
var react_chartjs_2_1 = require("react-chartjs-2");
chart_js_1.Chart.register(chart_js_1.CategoryScale, chart_js_1.LinearScale, chart_js_1.BarElement, chart_js_1.Title, chart_js_1.Tooltip, chart_js_1.Legend, chart_js_1.ArcElement, chart_js_1.PointElement, chart_js_1.LineElement);
// ─────────────────────────────────────────────────────────────────────────────
// KOMPONENT
// ─────────────────────────────────────────────────────────────────────────────
function FleetReportsHub() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var canView = user
        ? (0, permissions_1.hasPermission)("viewVehicles", user.rolePermissions, user.permissionOverrides)
        : false;
    // Stan czatu
    var _a = (0, react_1.useState)(""), prompt = _a[0], setPrompt = _a[1];
    var _b = (0, react_1.useState)(false), isThinking = _b[0], setIsThinking = _b[1];
    var _c = (0, react_1.useState)([
        { role: "ai", text: "Cześć! Jestem Twoim Asystentem Analitycznym. Zapytaj mnie o koszty floty, naprawy, zestawienia lub wykresy." }
    ]), chatHistory = _c[0], setChatHistory = _c[1];
    // Animowane kroki podczas "myślenia"
    var _d = (0, react_1.useState)(0), thinkingStep = _d[0], setThinkingStep = _d[1];
    var thinkingMessages = [
        "Analizuję treść pytania...",
        "Buduję plan zapytania do bazy danych...",
        "Pobieram dane z Firestore...",
        "Uruchamianie obliczeń Python...",
        "Generowanie wizualizacji...",
    ];
    (0, react_1.useEffect)(function () {
        var interval;
        if (isThinking) {
            setThinkingStep(0);
            interval = setInterval(function () {
                setThinkingStep(function (prev) {
                    return prev < thinkingMessages.length - 1 ? prev + 1 : prev;
                });
            }, 2800);
        }
        return function () { return clearInterval(interval); };
    }, [isThinking]);
    // Historia widgetów (do nawigacji wstecz/dalej)
    var _e = (0, react_1.useState)([]), widgetHistory = _e[0], setWidgetHistory = _e[1];
    var _f = (0, react_1.useState)(-1), currentWidgetIndex = _f[0], setCurrentWidgetIndex = _f[1];
    var _g = (0, react_1.useState)({ type: "none", data: null }), activeWidget = _g[0], setActiveWidget = _g[1];
    // Logi i tokeny
    var _h = (0, react_1.useState)([]), executionLogs = _h[0], setExecutionLogs = _h[1];
    var _j = (0, react_1.useState)(true), showLogs = _j[0], setShowLogs = _j[1];
    var _k = (0, react_1.useState)({ input: 0, output: 0 }), tokenUsage = _k[0], setTokenUsage = _k[1]; // 🪙 Licznik tokenów
    var chatEndRef = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(function () {
        var _a;
        (_a = chatEndRef.current) === null || _a === void 0 ? void 0 : _a.scrollIntoView({ behavior: "smooth" });
    }, [chatHistory, isThinking]);
    // ─────────────────────────────────────────────────────────────────────────
    // GŁÓWNA FUNKCJA — v5.0: wysyła TYLKO pytanie i historię
    // ─────────────────────────────────────────────────────────────────────────
    var handleAskAI = function () { return __awaiter(_this, void 0, void 0, function () {
        var userMsg, updatedHistory, res, data_1, newWidget_1, error_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!prompt.trim())
                        return [2 /*return*/];
                    userMsg = prompt.trim();
                    setPrompt("");
                    updatedHistory = __spreadArray(__spreadArray([], chatHistory, true), [
                        { role: "user", text: userMsg }
                    ], false);
                    setChatHistory(updatedHistory);
                    setIsThinking(true);
                    setExecutionLogs(["Wysyłam zapytanie do systemu analitycznego..."]);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/ai-analyst", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                question: userMsg,
                                currentHistory: updatedHistory, // 🚀 Wysyłamy poprawną historię z nowym pytaniem
                            })
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    data_1 = _b.sent();
                    if (data_1.error)
                        throw new Error(data_1.error);
                    if (data_1.usage) {
                        setTokenUsage(function (prev) { return ({
                            input: prev.input + data_1.usage.input,
                            output: prev.output + data_1.usage.output
                        }); });
                    }
                    setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        { role: "ai", text: data_1.message || "Oto wynik analizy." }
                    ], false); });
                    if ((_a = data_1.logs) === null || _a === void 0 ? void 0 : _a.length) {
                        setExecutionLogs(data_1.logs);
                    }
                    if (data_1.uiAction) {
                        newWidget_1 = {
                            type: data_1.uiAction.type,
                            data: data_1.uiAction.payload
                        };
                        setWidgetHistory(function (prev) {
                            var updated = __spreadArray(__spreadArray([], prev, true), [newWidget_1], false);
                            setCurrentWidgetIndex(updated.length - 1);
                            return updated;
                        });
                        setActiveWidget(newWidget_1);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    error_1 = _b.sent();
                    console.error(error_1);
                    setChatHistory(function (prev) { return __spreadArray(__spreadArray([], prev, true), [
                        { role: "ai", text: "Napotkałem problem: " + error_1.message }
                    ], false); });
                    return [3 /*break*/, 6];
                case 5:
                    setIsThinking(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var navigateHistory = function (index) {
        if (index >= 0 && index < widgetHistory.length) {
            setCurrentWidgetIndex(index);
            setActiveWidget(widgetHistory[index]);
        }
    };
    // ─────────────────────────────────────────────────────────────────────────
    // RENDEROWANIE CANVAS
    // ─────────────────────────────────────────────────────────────────────────
    var renderCanvas = function () {
        var _a;
        if (isThinking) {
            return (<div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50/90 backdrop-blur-sm rounded-3xl space-y-5 z-20">
                    <div className="relative flex items-center justify-center">
                        <div className="w-20 h-20 border-4 border-blue-100 rounded-full"/>
                        <div className="absolute w-20 h-20 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
                        <span className="absolute text-3xl">🤖</span>
                    </div>
                    <div className="text-center space-y-2 px-6">
                        <p className="font-black text-slate-700 text-base">Trwa analiza danych floty PESAM...</p>
                        <p className="text-xs text-blue-600 font-bold animate-pulse tracking-wide uppercase">
                            {thinkingMessages[thinkingStep]}
                        </p>
                    </div>
                </div>);
        }
        if (activeWidget.type === "none") {
            return (<div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 space-y-4">
                    <span className="text-6xl">📊</span>
                    <p className="font-bold text-slate-400">Canvas oczekuje na analizę</p>
                    <p className="text-xs text-center px-10 text-slate-300">
                        Zadaj pytanie — wykresy i tabele pojawią się tutaj automatycznie.
                    </p>
                </div>);
        }
        if (activeWidget.type === "chart" && activeWidget.data) {
            var COLORS_1 = [
                '#3b82f6', '#ef4444', '#10b981', '#f59e0b',
                '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'
            ];
            var chartData = {
                labels: activeWidget.data.labels,
                datasets: ((_a = activeWidget.data.datasets) === null || _a === void 0 ? void 0 : _a.length)
                    ? activeWidget.data.datasets.map(function (ds, i) { return ({
                        label: ds.label,
                        data: ds.values,
                        backgroundColor: COLORS_1[i % COLORS_1.length],
                        borderColor: COLORS_1[i % COLORS_1.length],
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                    }); })
                    : [{
                            label: activeWidget.data.datasetLabel || 'Wartość',
                            data: activeWidget.data.values,
                            backgroundColor: activeWidget.data.colors || COLORS_1,
                            borderWidth: 1,
                        }]
            };
            var options = {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { title: { display: true, text: activeWidget.data.title } }
            };
            return (<div className="absolute inset-0 flex flex-col items-center justify-center bg-white rounded-3xl p-6 border border-slate-100">
                    <div className="w-full h-[90%]">
                        {activeWidget.data.chartType === 'bar' && <react_chartjs_2_1.Bar data={chartData} options={options}/>}
                        {activeWidget.data.chartType === 'pie' && <react_chartjs_2_1.Pie data={chartData} options={options}/>}
                        {activeWidget.data.chartType === 'line' && <react_chartjs_2_1.Line data={chartData} options={options}/>}
                    </div>
                </div>);
        }
        if (activeWidget.type === "table" && activeWidget.data) {
            return (<div className="absolute inset-0 flex flex-col bg-white rounded-3xl p-6 border border-slate-100 overflow-hidden">
                    <h3 className="font-black text-slate-700 text-lg mb-4">{activeWidget.data.title}</h3>
                    <div className="flex-1 overflow-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0">
                                <tr>
                                    {activeWidget.data.columns.map(function (col, i) { return (<th key={i} className="p-3 font-bold text-slate-600 border-b">{col}</th>); })}
                                </tr>
                            </thead>
                            <tbody>
                                {activeWidget.data.rows.map(function (row, i) { return (<tr key={i} className="border-b hover:bg-slate-50 transition">
                                        {row.map(function (cell, j) { return (<td key={j} className="p-3 text-slate-600">{cell}</td>); })}
                                    </tr>); })}
                            </tbody>
                        </table>
                    </div>
                </div>);
        }
        if (activeWidget.type === "kpi" && activeWidget.data) {
            return (<div className="absolute inset-0 flex flex-col bg-white rounded-3xl p-6 border border-slate-100 overflow-y-auto">
                    <h3 className="font-black text-slate-700 text-lg mb-6">{activeWidget.data.title}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {activeWidget.data.metrics.map(function (metric, i) { return (<div key={i} className="bg-slate-50 border border-slate-100 p-5 rounded-2xl">
                                <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                                    {metric.label}
                                </span>
                                <span className="text-3xl font-black text-slate-800 mt-1 block">
                                    {metric.value}
                                </span>
                            </div>); })}
                    </div>
                </div>);
        }
        return null;
    };
    if (!canView) {
        return <div className="p-10 text-center text-red-500 font-bold">Brak uprawnień do raportów.</div>;
    }
    // ─────────────────────────────────────────────────────────────────────────
    // RENDER
    // ─────────────────────────────────────────────────────────────────────────
    return (<div className="p-6 md:p-10 max-w-[1600px] mx-auto h-[calc(100vh-60px)] flex flex-col space-y-4">

            {/* Nagłówek */}
            <div className="flex justify-between items-center pb-2">
                <div>
                    <link_1.default href="/dashboard/vehicles" className="text-slate-400 hover:text-slate-800 text-sm font-bold transition flex items-center gap-1">
                        ⬅ Powrót do Floty
                    </link_1.default>
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight mt-2 flex items-center gap-3">
                        🤖 AI Data Analyst
                        <span className="bg-purple-100 text-purple-700 text-[10px] uppercase px-2 py-1 rounded-lg">
                            Architektura Server-First
                        </span>
                    </h1>
                </div>
            </div>

            {/* Główny widok: Czat + Canvas */}
            <div className="flex-1 flex flex-col lg:flex-row gap-6 min-h-0">

                {/* LEWA: Czat */}
                <div className="w-full lg:w-1/3 bg-white border border-slate-200 rounded-3xl shadow-sm flex flex-col overflow-hidden">

                    {/* Nagłówek czatu */}
                    <div className="bg-slate-50 border-b border-slate-200 p-4 font-bold text-slate-700 text-sm flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"/>
                            Konsola poleceń AI
                        </div>
                        {(tokenUsage.input > 0 || tokenUsage.output > 0) && (<div className="text-[10px] text-slate-500 font-mono font-medium bg-slate-200/50 px-2 py-1 rounded-md flex gap-3 border border-slate-200">
                                <span title="Tokeny wejściowe">
                                    In: <span className="font-bold text-blue-600">{(tokenUsage.input / 1000).toFixed(1)}k</span>
                                </span>
                                <span title="Tokeny wyjściowe">
                                    Out: <span className="font-bold text-emerald-600">{tokenUsage.output}</span>
                                </span>
                            </div>)}
                    </div>

                    {/* Wiadomości */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                        {chatHistory.map(function (msg, i) { return (<div key={i} className={"flex ".concat(msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                                <div className={"max-w-[85%] p-3 rounded-2xl text-sm ".concat(msg.role === 'user'
                ? 'bg-blue-600 text-white rounded-br-none'
                : 'bg-slate-100 text-slate-700 rounded-bl-none border border-slate-200')}>
                                    {msg.text}
                                </div>
                            </div>); })}
                        {isThinking && (<div className="flex justify-start">
                                <div className="bg-slate-100 text-slate-500 p-3 rounded-2xl rounded-bl-none border border-slate-200 text-xs flex gap-2 items-center">
                                    <span className="animate-spin text-blue-600 font-bold">⚙</span>
                                    <span>{thinkingMessages[thinkingStep]}</span>
                                </div>
                            </div>)}
                        <div ref={chatEndRef}/>
                    </div>

                    {/* Logi analizy */}
                    {executionLogs.length > 0 && (<div className="border-t border-slate-200 bg-slate-50 p-4 max-h-[220px] overflow-y-auto">
                            <div className="flex justify-between items-center mb-3">
                                <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                                    🧠 Przebieg analizy
                                </span>
                                <button onClick={function () { return setShowLogs(!showLogs); }} className="text-[10px] font-bold text-blue-600 hover:text-blue-800 uppercase">
                                    {showLogs ? "Zwiń" : "Rozwiń"}
                                </button>
                            </div>
                            {showLogs && (<div className="space-y-2 text-xs text-slate-600">
                                    {executionLogs.map(function (log, i) { return (<div key={i} className="p-2 rounded-xl border bg-white border-slate-100 flex gap-2">
                                            <span className="text-emerald-600">⚙</span>
                                            <span className="leading-relaxed">{log}</span>
                                        </div>); })}
                                </div>)}
                        </div>)}

                    {/* Input */}
                    <div className="p-4 bg-white border-t border-slate-100">
                        <div className="relative">
                            <input type="text" value={prompt} onChange={function (e) { return setPrompt(e.target.value); }} onKeyDown={function (e) { return e.key === 'Enter' && handleAskAI(); }} placeholder="np. Zrób wykres kosztów na auta..." disabled={isThinking} className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-4 pr-12 text-sm outline-none focus:border-blue-500 focus:bg-white transition"/>
                            <button onClick={handleAskAI} disabled={isThinking || !prompt.trim()} className="absolute right-2 top-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white p-1.5 rounded-xl transition-colors">
                                ⬆️
                            </button>
                        </div>
                    </div>
                </div>

                {/* PRAWA: Canvas */}
                <div className="w-full lg:w-2/3 bg-slate-50 border border-slate-200 border-dashed rounded-3xl p-4 relative overflow-hidden flex flex-col">
                    <div className="flex justify-between items-center mb-4 z-10">
                        <div className="text-xs font-black text-slate-400 uppercase tracking-widest">
                            Strefa Wizualizacji (Canvas)
                        </div>
                        {widgetHistory.length > 1 && (<div className="flex items-center gap-3 bg-white px-3 py-1.5 rounded-2xl border shadow-sm">
                                <button onClick={function () { return navigateHistory(currentWidgetIndex - 1); }} disabled={currentWidgetIndex <= 0} className="text-xs font-bold text-blue-600 disabled:text-slate-300 hover:text-blue-800 transition">
                                    ◀ Wstecz
                                </button>
                                <span className="text-[11px] font-bold text-slate-500">
                                    {currentWidgetIndex + 1} / {widgetHistory.length}
                                </span>
                                <button onClick={function () { return navigateHistory(currentWidgetIndex + 1); }} disabled={currentWidgetIndex >= widgetHistory.length - 1} className="text-xs font-bold text-blue-600 disabled:text-slate-300 hover:text-blue-800 transition">
                                    Dalej ▶
                                </button>
                            </div>)}
                    </div>

                    <div className="flex-1 w-full relative">
                        {renderCanvas()}
                    </div>
                </div>
            </div>
        </div>);
}
