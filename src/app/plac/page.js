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
exports.default = PlacPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var link_1 = require("next/link");
var navigation_1 = require("next/navigation");
var PlacVoiceHub_1 = require("@/components/plac/PlacVoiceHub");
function PlacPage() {
    var _this = this;
    var _a;
    var _b = (0, AuthContext_1.useAuth)(), user = _b.user, signOut = _b.signOut;
    var router = (0, navigation_1.useRouter)();
    var _c = (0, react_1.useState)(true), isOnline = _c[0], setIsOnline = _c[1];
    var _d = (0, react_1.useState)(false), isPwaModalOpen = _d[0], setIsPwaModalOpen = _d[1];
    var _e = (0, react_1.useState)(null), modalInfo = _e[0], setModalInfo = _e[1];
    (0, react_1.useEffect)(function () {
        if (typeof window !== "undefined") {
            setIsOnline(navigator.onLine);
            var handleOnline_1 = function () { return setIsOnline(true); };
            var handleOffline_1 = function () { return setIsOnline(false); };
            window.addEventListener("online", handleOnline_1);
            window.addEventListener("offline", handleOffline_1);
            return function () {
                window.removeEventListener("online", handleOnline_1);
                window.removeEventListener("offline", handleOffline_1);
            };
        }
    }, []);
    (0, react_1.useEffect)(function () {
        if (!modalInfo && !isPwaModalOpen)
            return;
        var handleKey = function (e) {
            if (e.key === "Escape") {
                setModalInfo(null);
                setIsPwaModalOpen(false);
            }
        };
        window.addEventListener("keydown", handleKey);
        return function () { return window.removeEventListener("keydown", handleKey); };
    }, [modalInfo, isPwaModalOpen]);
    var handleSignOut = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, signOut()];
                case 1:
                    _a.sent();
                    router.replace("/login");
                    return [2 /*return*/];
            }
        });
    }); };
    var userName = (user === null || user === void 0 ? void 0 : user.firstName) || "Pracowniku";
    var userRole = (_a = user === null || user === void 0 ? void 0 : user.role) !== null && _a !== void 0 ? _a : "Pracownik placu";
    return (<div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none pb-12">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur shadow-xl">
        <div className="max-w-xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-3xl" aria-hidden="true">🏗️</span>
            <div className="min-w-0">
              <h1 className="text-lg font-black tracking-wider text-amber-400 leading-tight uppercase">
                PESAM PLAC
              </h1>
              <p className="text-[11px] font-bold text-slate-400 tracking-wide leading-tight">
                Panel Operacyjny Placu i Kierowców
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={"inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-black tracking-wider uppercase whitespace-nowrap ".concat(isOnline
            ? "border-emerald-700/60 bg-emerald-950/80 text-emerald-400"
            : "border-amber-700/60 bg-amber-950/80 text-amber-400")}>
              {isOnline ? "🟢 Online" : "🟠 Offline"}
            </span>

            <button type="button" onClick={function () { return setIsPwaModalOpen(true); }} className="flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-600/20 px-3 py-2 text-xs font-bold text-blue-300 hover:bg-blue-600/30 active:scale-95 transition min-h-[40px]">
              <span aria-hidden="true">📱</span>
              <span className="hidden sm:inline">Na telefon</span>
            </button>

            <button type="button" onClick={handleSignOut} title="Wyloguj" className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 active:scale-95 transition min-h-[40px]">
              <span aria-hidden="true">🚪</span>
              <span className="hidden sm:inline">Wyloguj</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-xl mx-auto w-full p-4 flex-1 space-y-4">
        {/* Globalny Hub Głosowego Asystenta AI Multi-Agent (Google A2A) */}
        <PlacVoiceHub_1.default userName={userName} userId={user === null || user === void 0 ? void 0 : user.uid} userEmail={(user === null || user === void 0 ? void 0 : user.email) || ""}/>

        {/* 4 Duże Kafelki Menu */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {/* Kafelek 0: Meldunek Zakupu Kierowcy */}
          <link_1.default href="/plac/meldunek" className="sm:col-span-2 group relative block rounded-3xl border border-emerald-500/50 bg-gradient-to-br from-emerald-500/20 via-slate-900 to-slate-950 p-5 shadow-lg hover:border-emerald-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">🎙️</div>
              <h3 className="text-lg font-black text-emerald-400 group-hover:text-emerald-300 transition">
                🎙️ Meldunek Zakupu
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Powiedz gdzie, co i na jaką budowę kupiłeś (WZ lub faktura KSeF)
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-black text-slate-950 shadow">
              <span>Zgłoś zakup →</span>
            </div>
          </link_1.default>

          {/* Kafelek 1: Resztki i Odpady */}
          <link_1.default href="/plac/resztki" className="group relative block rounded-3xl border border-amber-500/40 bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-amber-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">🧱</div>
              <h3 className="text-lg font-black text-amber-400 group-hover:text-amber-300 transition">
                Resztki i Odpady
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Magazyn końcówek budowlanych, dodawanie zdjęć aparatem, szybki przegląd stanów
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 shadow">
              <span>Otwórz magazyn resztek</span>
              <span>→</span>
            </div>
          </link_1.default>

          {/* Kafelek 2: Zamówienia Dzisiejsze */}
          <link_1.default href="/plac/zamowienia" className="group relative block rounded-3xl border border-blue-500/40 bg-gradient-to-br from-blue-500/15 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-blue-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">📦</div>
              <h3 className="text-lg font-black text-blue-400 group-hover:text-blue-300 transition">
                Zamówienia Dzisiejsze
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Aktualne zlecenia materiałowe z danego dnia w systemie (dla kierowców i załadunku)
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-black text-white shadow">
              <span>Zobacz zamówienia</span>
              <span>→</span>
            </div>
          </link_1.default>

          {/* Kafelek 3: Wypisz Protokół */}
          <link_1.default href="/plac/protokol" className="group relative block rounded-3xl border border-purple-500/40 bg-gradient-to-br from-purple-500/15 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-purple-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">📋</div>
              <h3 className="text-lg font-black text-purple-400 group-hover:text-purple-300 transition">
                Wypisz Protokół
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Mobilny szkic zwrotu sprzętu z budowy, osprzęt oraz nagranie głosowe AI dla resztek
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-purple-600 hover:bg-purple-500 px-3.5 py-2 text-xs font-black text-white shadow">
              <span>Wypisz protokół</span>
              <span>→</span>
            </div>
          </link_1.default>

          {/* Kafelek: Zgłoś Zwrot Bez Protokołu (Głosowy Asystent AI) */}
          <link_1.default href="/plac/zwrot-bez-protokolu" className="group relative block rounded-3xl border border-indigo-500/40 bg-gradient-to-br from-indigo-500/20 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-indigo-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-4xl" aria-hidden="true">🎙️</div>
                <span className="text-[10px] uppercase font-black tracking-wider bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 px-2 py-0.5 rounded-full">
                  AI Głosowe
                </span>
              </div>
              <h3 className="text-lg font-black text-indigo-400 group-hover:text-indigo-300 transition">
                Zgłoś Zwrot Bez Protokołu
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Aplikacja rozmawia na głos z magazynierem: dopytuje o budowę, kierowcę i sprawdza pospinanie desek oraz reguły
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-black text-white shadow">
              <span>Zgłoś zwrot głosowo</span>
              <span>→</span>
            </div>
          </link_1.default>

          {/* Kafelek 4: Inwentaryzacja */}
          <link_1.default href="/plac/inwentaryzacja" className="group relative block rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-emerald-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">📊</div>
              <h3 className="text-lg font-black text-emerald-400 group-hover:text-emerald-300 transition">
                Inwentaryzacja
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Przegląd narzędzi, zmiana statusu, serwis oraz korekta stanów ilościowych (BULK)
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-black text-white shadow">
              <span>Otwórz inwentaryzację</span>
              <span>→</span>
            </div>
          </link_1.default>

          {/* Kafelek 5: Archiwum Tarnów */}
          <link_1.default href="/plac/tarnow" className="group relative block rounded-3xl border border-rose-500/40 bg-gradient-to-br from-rose-500/15 via-slate-900 to-slate-950 p-5 min-h-[170px] shadow-lg hover:border-rose-400 active:scale-[0.98] transition flex flex-col justify-between">
            <div>
              <div className="text-4xl mb-2" aria-hidden="true">🗂️</div>
              <h3 className="text-lg font-black text-rose-400 group-hover:text-rose-300 transition">
                Nagraj Teczkę — Archiwum Tarnów
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Nagraj filmik teczki telefonem → AI uzupełni wykaz dokumentów → pobierz gotowy Word
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 self-start rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-black text-white shadow">
              <span>🎥 Nagraj teczkę</span>
              <span>→</span>
            </div>
          </link_1.default>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 mt-auto">
        <div className="max-w-xl mx-auto w-full p-4 space-y-3 text-center">
          <link_1.default href="/dashboard/inventory" className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-3 text-xs font-bold text-slate-300 transition">
            <span>Przejdź do pełnego panelu ERP na komputerze</span>
            <span>🖥️</span>
          </link_1.default>
          <p className="text-[11px] text-slate-400">
            Zalogowano jako: <span className="font-bold text-slate-200">{userName}</span> · Rola:{" "}
            <span className="font-bold text-amber-400">{userRole}</span>
          </p>
        </div>
      </footer>

      {/* Info Modal (Kafelki w przygotowaniu) */}
      {modalInfo && (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in" onClick={function () { return setModalInfo(null); }} role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl text-center" onClick={function (e) { return e.stopPropagation(); }}>
            <div className="text-5xl mb-2" aria-hidden="true">
              {modalInfo.icon}
            </div>
            <h2 className="text-lg font-black text-white">
              {modalInfo.title}
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-slate-300 bg-slate-800/60 p-4 rounded-2xl border border-slate-700/50">
              {modalInfo.desc}
            </p>
            <button type="button" onClick={function () { return setModalInfo(null); }} className="mt-5 w-full rounded-2xl bg-amber-500 hover:bg-amber-400 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-950 active:scale-95 transition">
              Rozumiem, wracam
            </button>
          </div>
        </div>)}

      {/* PWA Install Modal */}
      {isPwaModalOpen && (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in" onClick={function () { return setIsPwaModalOpen(false); }} role="dialog" aria-modal="true">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl" onClick={function (e) { return e.stopPropagation(); }}>
            <div className="text-4xl text-center mb-2" aria-hidden="true">📱</div>
            <h2 className="text-center text-lg font-black text-white uppercase tracking-wider">
              Aplikacja na telefon
            </h2>
            <p className="mt-1 text-center text-xs text-slate-400">
              Zainstaluj PESAM PLAC na pulpicie telefonu, aby mieć natychmiastowy dostęp w terenie.
            </p>

            <div className="mt-4 space-y-3">
              <section className="rounded-2xl border border-slate-700/60 bg-slate-800/60 p-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-400 uppercase">
                  <span>🍏</span> iPhone (Safari)
                </h3>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-300">
                  <li>Otwórz stronę w <b>Safari</b>.</li>
                  <li>Dotknij przycisku <b>Udostępnij</b> (kwadrat ze strzałką w górę).</li>
                  <li>Wybierz <b>„Do ekranu początkowego”</b>.</li>
                  <li>Potwierdź klikając <b>Dodaj</b>.</li>
                </ol>
              </section>

              <section className="rounded-2xl border border-slate-700/60 bg-slate-800/60 p-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-400 uppercase">
                  <span>🤖</span> Android (Chrome)
                </h3>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-300">
                  <li>Otwórz stronę w <b>Chrome</b>.</li>
                  <li>Dotknij <b>trzy kropki ⋮</b> w prawym górnym rogu.</li>
                  <li>Wybierz <b>„Dodaj do ekranu głównego”</b> lub <b>„Zainstaluj aplikację”</b>.</li>
                </ol>
              </section>
            </div>

            <button type="button" onClick={function () { return setIsPwaModalOpen(false); }} className="mt-5 w-full rounded-2xl bg-amber-500 hover:bg-amber-400 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-950 active:scale-95 transition">
              Zamknij
            </button>
          </div>
        </div>)}
    </div>);
}
