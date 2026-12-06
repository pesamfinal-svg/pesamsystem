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
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = PlacVoiceHub;
var react_1 = require("react");
var navigation_1 = require("next/navigation");
function PlacVoiceHub(_a) {
    var _this = this;
    var _b, _c;
    var userName = _a.userName, userId = _a.userId, userEmail = _a.userEmail;
    var router = (0, navigation_1.useRouter)();
    var _d = (0, react_1.useState)(""), inputText = _d[0], setInputText = _d[1];
    var _e = (0, react_1.useState)(false), isListening = _e[0], setIsListening = _e[1];
    var _f = (0, react_1.useState)(false), isThinking = _f[0], setIsThinking = _f[1];
    var _g = (0, react_1.useState)(false), isSpeaking = _g[0], setIsSpeaking = _g[1];
    var _h = (0, react_1.useState)(true), isAudioEnabled = _h[0], setIsAudioEnabled = _h[1];
    var _j = (0, react_1.useState)(null), lastResult = _j[0], setLastResult = _j[1];
    var _k = (0, react_1.useState)(""), lastQuery = _k[0], setLastQuery = _k[1];
    var _l = (0, react_1.useState)(false), isExpanded = _l[0], setIsExpanded = _l[1];
    var recognitionRef = (0, react_1.useRef)(null);
    var isAudioEnabledRef = (0, react_1.useRef)(isAudioEnabled);
    isAudioEnabledRef.current = isAudioEnabled;
    (0, react_1.useEffect)(function () {
        return function () {
            if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
            }
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.abort();
                }
                catch (_a) { }
            }
        };
    }, []);
    // Synteza mowy (TTS)
    var speakText = function (text) {
        if (!isAudioEnabledRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
            return;
        }
        try {
            window.speechSynthesis.cancel();
            var cleanText = text
                .replace(/[*#_~`]/g, "")
                .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
                .trim();
            var utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.lang = "pl-PL";
            utterance.rate = 1.05;
            var voices = window.speechSynthesis.getVoices();
            var plVoice = voices.find(function (v) { return v.lang.startsWith("pl") || v.lang.includes("PL"); });
            if (plVoice)
                utterance.voice = plVoice;
            utterance.onstart = function () { return setIsSpeaking(true); };
            utterance.onend = function () { return setIsSpeaking(false); };
            utterance.onerror = function () { return setIsSpeaking(false); };
            window.speechSynthesis.speak(utterance);
        }
        catch (e) {
            console.warn("Błąd SpeechSynthesis:", e);
            setIsSpeaking(false);
        }
    };
    // Rozpoznawanie mowy (STT)
    var startListening = function () {
        if (typeof window === "undefined")
            return;
        var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Twoja przeglądarka nie obsługuje rozpoznawania mowy. Możesz wpisać polecenie w polu tekstowym.");
            return;
        }
        if (isSpeaking) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
        }
        try {
            if (recognitionRef.current) {
                recognitionRef.current.abort();
            }
            var recognition = new SpeechRecognition();
            recognition.lang = "pl-PL";
            recognition.interimResults = false;
            recognition.maxAlternatives = 1;
            recognition.onstart = function () {
                setIsListening(true);
            };
            recognition.onresult = function (event) {
                var transcript = event.results[0][0].transcript;
                if (transcript && transcript.trim()) {
                    handleSend(transcript.trim());
                }
            };
            recognition.onerror = function (event) {
                console.warn("SpeechRecognition error:", event.error);
                setIsListening(false);
            };
            recognition.onend = function () {
                setIsListening(false);
            };
            recognitionRef.current = recognition;
            recognition.start();
        }
        catch (e) {
            console.error("Błąd startu mikrofonu:", e);
            setIsListening(false);
        }
    };
    var stopListening = function () {
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            }
            catch (_a) { }
        }
        setIsListening(false);
    };
    // Wysłanie zapytania do Orchestratora A2A
    var handleSend = function (text) { return __awaiter(_this, void 0, void 0, function () {
        var res, result_1, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!text.trim() || isThinking)
                        return [2 /*return*/];
                    stopListening();
                    if (typeof window !== "undefined" && "speechSynthesis" in window) {
                        window.speechSynthesis.cancel();
                        setIsSpeaking(false);
                    }
                    setLastQuery(text.trim());
                    setInputText("");
                    setIsThinking(true);
                    setIsExpanded(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch("/api/plac/ai-orchestrator", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                userMessage: text.trim(),
                                userContext: {
                                    userId: userId,
                                    userName: userName,
                                    userEmail: userEmail
                                }
                            })
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    result_1 = _a.sent();
                    setLastResult(result_1);
                    if (result_1.speechReply) {
                        speakText(result_1.speechReply);
                    }
                    // Jeśli intencja to bezpośrednia nawigacja z automatycznym przekierowaniem
                    if (result_1.navigateTo && result_1.intent === "RETURN_NO_PROTOCOL") {
                        setTimeout(function () {
                            router.push(result_1.navigateTo);
                        }, 1200);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    console.error("Błąd Orchestratora AI:", err_1);
                    setLastResult({
                        intent: "ERROR",
                        agentId: null,
                        agentName: null,
                        state: "FAILED",
                        speechReply: "Nie udało się połączyć z zespołem agentów. Spróbuj ponownie."
                    });
                    return [3 /*break*/, 6];
                case 5:
                    setIsThinking(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    return (<section className="relative overflow-hidden rounded-3xl border-2 border-indigo-500/40 bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-2xl space-y-4">
            {/* Nagłówek Huba AI */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="text-xl">🎙️</span>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                                Cześć, {userName}!
                            </h2>
                            <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                                A2A Multi-Agent
                            </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-400">
                            Powiedz lub wpisz polecenie dla placu
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {/* Wycisz / Włącz mowę */}
                    <button type="button" onClick={function () {
            var next = !isAudioEnabled;
            setIsAudioEnabled(next);
            if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
                setIsSpeaking(false);
            }
        }} className={"p-2 rounded-xl border text-xs transition ".concat(isAudioEnabled
            ? "border-indigo-500/40 bg-indigo-950/80 text-indigo-300"
            : "border-slate-800 bg-slate-900 text-slate-500")} title={isAudioEnabled ? "Głos włączony" : "Głos wyłączony"}>
                        {isAudioEnabled ? "🔊" : "🔇"}
                    </button>

                    {/* Pulsujący wskaźnik aktywności */}
                    <div className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-xl">
                        <span className={"w-2 h-2 rounded-full ".concat(isThinking ? "bg-amber-400 animate-spin" : isListening ? "bg-red-500 animate-ping" : "bg-emerald-400 animate-pulse")}/>
                        <span className="text-[10px] font-black text-emerald-300 uppercase tracking-wider hidden sm:inline">
                            {isThinking ? "Przetwarzam" : isListening ? "Słucham" : "Gotowy"}
                        </span>
                    </div>
                </div>
            </div>

            {/* Pasek wejścia mowy i tekstu */}
            <form onSubmit={function (e) {
            e.preventDefault();
            handleSend(inputText);
        }} className="flex items-center gap-2">
                <div className="relative flex-1">
                    <input type="text" value={inputText} onChange={function (e) { return setInputText(e.target.value); }} placeholder={isListening ? "Mów teraz do mikrofonu..." : "Wpisz lub kliknij mikrofon..."} disabled={isThinking} className="w-full bg-slate-950/90 border border-slate-700/80 focus:border-indigo-500 rounded-2xl py-3 pl-4 pr-10 text-xs sm:text-sm text-slate-100 placeholder-slate-500 outline-none transition shadow-inner font-medium"/>
                    {inputText && (<button type="button" onClick={function () { return setInputText(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs font-bold">
                            ✕
                        </button>)}
                </div>

                {/* Przycisk Mikrofonu (1-tap talk) */}
                <button type="button" onClick={isListening ? stopListening : startListening} disabled={isThinking} className={"h-11 px-4 rounded-2xl font-black text-sm flex items-center justify-center gap-1.5 transition active:scale-95 shrink-0 shadow-lg ".concat(isListening
            ? "bg-red-600 hover:bg-red-500 text-white animate-pulse shadow-red-900/50"
            : "bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white shadow-indigo-900/40")} title={isListening ? "Zatrzymaj nasłuch" : "Kliknij i mów"}>
                    <span className="text-base">{isListening ? "⏹️" : "🎙️"}</span>
                    <span className="hidden sm:inline">{isListening ? "Słucham..." : "Mów"}</span>
                </button>

                {/* Przycisk Wyślij tekst */}
                {inputText.trim() && (<button type="submit" disabled={isThinking} className="h-11 px-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-300 font-black text-xs transition active:scale-95 shrink-0">
                        Wyślij
                    </button>)}
            </form>

            {/* Szybkie polecenia (Quick Chips) */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px]">
                <button type="button" onClick={function () { return handleSend("Dopisz 20 zł na Tuchów"); }} className="whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white hover:border-indigo-400 active:scale-95 transition">
                    💰 "Dopisz 20 zł na Tuchów"
                </button>
                <button type="button" onClick={function () { return handleSend("Gdzie jest młotowiertarka 61?"); }} className="whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white hover:border-indigo-400 active:scale-95 transition">
                    🔧 "Gdzie jest młotowiertarka 61?"
                </button>
                <button type="button" onClick={function () { return handleSend("Co dzisiaj jedzie na wyjazd?"); }} className="whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white hover:border-indigo-400 active:scale-95 transition">
                    📦 "Co dzisiaj na wyjazd?"
                </button>
                <button type="button" onClick={function () { return handleSend("Chcę zgłosić zwrot bez protokołu"); }} className="whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white hover:border-indigo-400 active:scale-95 transition">
                    📋 "Zgłoś zwrot"
                </button>
            </div>

            {/* Interaktywny Panel Odpowiedzi i Kart Wynikowych */}
            {isExpanded && (lastQuery || lastResult || isThinking) && (<div className="bg-slate-950/80 rounded-2xl border border-slate-800 p-3.5 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                    {/* Zapytanie użytkownika */}
                    {lastQuery && (<div className="flex items-start gap-2">
                            <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-lg font-bold">Ty:</span>
                            <p className="text-xs font-semibold text-slate-200">{lastQuery}</p>
                        </div>)}

                    {/* Odpowiedź AI / Status myślenia */}
                    {isThinking ? (<div className="flex items-center gap-2 text-xs text-indigo-300 font-bold animate-pulse">
                            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping"/>
                            <span>Mózg A2A deleguje zadanie do agenta...</span>
                        </div>) : lastResult ? (<div className="space-y-2.5 pt-1 border-t border-slate-800/80">
                            {/* Odpowiedź słowna + Badge agenta */}
                            <div className="flex items-start justify-between gap-2">
                                <div className="space-y-1">
                                    {lastResult.agentName && (<span className="inline-block text-[10px] font-black uppercase tracking-wider text-indigo-400 bg-indigo-500/10 border border-indigo-500/30 px-2 py-0.5 rounded-md">
                                            🤖 {lastResult.agentName}
                                        </span>)}
                                    <p className="text-xs sm:text-sm font-bold text-white leading-relaxed">
                                        {lastResult.speechReply}
                                    </p>
                                </div>
                            </div>

                            {/* KARTA WYNIKOWA: Wydatki (Expense) */}
                            {lastResult.intent === "EXPENSE" && lastResult.data && (<div className="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 text-xs space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-emerald-400">✓ Wydatek Zarejestrowany</span>
                                        <span className="font-black text-sm text-white">{lastResult.data.amount} PLN</span>
                                    </div>
                                    <div className="text-slate-300">
                                        Budowa: <strong className="text-white">{lastResult.data.siteName}</strong>
                                    </div>
                                    <div className="text-slate-300">
                                        Tytuł: <span className="text-slate-200">{lastResult.data.title}</span>
                                    </div>
                                    <div className="text-[10px] text-emerald-400/80 font-mono">
                                        Kategoria: {lastResult.data.category} · Status: Zapisano w bazie
                                    </div>
                                </div>)}

                            {/* KARTA WYNIKOWA: Sprzęt (Equipment) */}
                            {lastResult.intent === "EQUIPMENT" && ((_b = lastResult.data) === null || _b === void 0 ? void 0 : _b.items) && (<div className="space-y-2">
                                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                                        Dopasowany sprzęt w bazie ({lastResult.data.items.length}):
                                    </span>
                                    <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-1">
                                        {lastResult.data.items.map(function (it) {
                        var _a, _b;
                        return (<div key={it.id} className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-xs flex items-center justify-between gap-2">
                                                <div>
                                                    <div className="font-black text-white">{it.name}</div>
                                                    <div className="text-[10px] text-slate-400">
                                                        {it.inventoryNumber ? "Nr mag: ".concat(it.inventoryNumber) : it.category}
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[11px] font-bold text-indigo-300">
                                                        {((_b = (_a = it.locations) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.siteName) || "Brak alokacji"}
                                                    </div>
                                                    <span className={"text-[9px] font-bold px-1.5 py-0.5 rounded ".concat(it.status === "SPRAWNY" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300")}>
                                                        {it.status}
                                                    </span>
                                                </div>
                                            </div>);
                    })}
                                    </div>
                                </div>)}

                            {/* KARTA WYNIKOWA: Zamówienia (Orders) */}
                            {lastResult.intent === "ORDERS" && ((_c = lastResult.data) === null || _c === void 0 ? void 0 : _c.orders) && (<div className="space-y-1.5">
                                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                                        Dzisiejsze zlecenia:
                                    </span>
                                    <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                                        {lastResult.data.orders.map(function (ord) { return (<div key={ord.id} className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-xs flex items-center justify-between">
                                                <div>
                                                    <div className="font-bold text-white">{ord.siteName}</div>
                                                    <div className="text-[10px] text-slate-400">Zamówienie #{ord.orderId}</div>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-indigo-300 font-bold">{ord.itemsCount} poz.</span>
                                                    <div className="text-[9px] text-slate-500 uppercase">{ord.status}</div>
                                                </div>
                                            </div>); })}
                                    </div>
                                </div>)}

                            {/* Przycisk Nawigacji jeśli intencja wskazała podstronę */}
                            {lastResult.navigateTo && (<button type="button" onClick={function () { return router.push(lastResult.navigateTo); }} className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow transition active:scale-95">
                                    <span>Przejdź do modułu</span>
                                    <span>→</span>
                                </button>)}

                            {/* Dynamiczne podpowiedzi (quick replies) */}
                            {lastResult.quickReplies && lastResult.quickReplies.length > 0 && (<div className="flex flex-wrap gap-1.5 pt-1">
                                    {lastResult.quickReplies.map(function (qr, idx) { return (<button key={idx} type="button" onClick={function () { return handleSend(qr); }} className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-indigo-300 hover:text-white border border-slate-700 transition">
                                            {qr}
                                        </button>); })}
                                </div>)}
                        </div>) : null}
                </div>)}
        </section>);
}
