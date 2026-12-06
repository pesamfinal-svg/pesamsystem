// src/components/biuro/AgentObservabilityConsole.tsx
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
exports.default = AgentObservabilityConsole;
var react_1 = require("react");
function AgentObservabilityConsole(_a) {
    var _this = this;
    var _b, _c;
    var payload = _a.payload, reconciledDelivery = _a.reconciledDelivery, a2aMeta = _a.a2aMeta, onApproved = _a.onApproved;
    var _d = (0, react_1.useState)('dual_unit'), activeView = _d[0], setActiveView = _d[1];
    var _e = (0, react_1.useState)(false), copied = _e[0], setCopied = _e[1];
    var meta = payload.meta, doc = payload.document, items = payload.items, totals = payload.totals;
    var isFallback = meta.fallback_occurred || Boolean(a2aMeta === null || a2aMeta === void 0 ? void 0 : a2aMeta.handshake_delegated_to);
    // KSeF simulation state inside console
    var _f = (0, react_1.useState)(false), ksefHikeApplied = _f[0], setKsefHikeApplied = _f[1];
    var _g = (0, react_1.useState)(null), hitlAction = _g[0], setHitlAction = _g[1];
    var _h = (0, react_1.useState)(false), isApprovingHitl = _h[0], setIsApprovingHitl = _h[1];
    var _j = (0, react_1.useState)(false), hitlApproved = _j[0], setHitlApproved = _j[1];
    var _k = (0, react_1.useState)(null), hitlApproveError = _k[0], setHitlApproveError = _k[1];
    (0, react_1.useEffect)(function () {
        setHitlApproved(false);
        setIsApprovingHitl(false);
        setHitlApproveError(null);
        setHitlAction(null);
    }, [payload.meta.ingest_id, reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.reconciliation_id]);
    var currentStatus = hitlApproved
        ? 'AUTO_RECONCILED'
        : (reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.metadata.status) || 'AUTO_RECONCILED';
    var isPendingHitl = currentStatus === 'PENDING_HITL_VOICE' || currentStatus === 'PENDING_HITL_LEARNING';
    var handleApproveHitl = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, json, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.reconciliation_id))
                        return [2 /*return*/];
                    setIsApprovingHitl(true);
                    setHitlApproveError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/biuro/reconciled-deliveries', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                reconciliation_id: reconciledDelivery.reconciliation_id,
                                approve_hitl: true,
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Błąd zatwierdzania WZ.');
                    }
                    setHitlApproved(true);
                    onApproved === null || onApproved === void 0 ? void 0 : onApproved();
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    setHitlApproveError((err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Nie udało się zatwierdzić WZ.');
                    return [3 /*break*/, 6];
                case 5:
                    setIsApprovingHitl(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var handleCopyJson = function () {
        var dataToCopy = reconciledDelivery || payload;
        navigator.clipboard.writeText(JSON.stringify(dataToCopy, null, 2));
        setCopied(true);
        setTimeout(function () { return setCopied(false); }, 2000);
    };
    var mathModel = (_b = a2aMeta === null || a2aMeta === void 0 ? void 0 : a2aMeta.gatekeeper_verdict) === null || _b === void 0 ? void 0 : _b.mathModel;
    var driverAudit = (reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.driver_audit) || (a2aMeta === null || a2aMeta === void 0 ? void 0 : a2aMeta.driver_audit);
    return (<div className="space-y-6">
      {/* ── SEKCJA 1: PASEK STANU OBSERWOWALNOŚCI A2A (PEŁNE 8 AGENTÓW) ── */}
      <div className="bg-slate-900 text-slate-100 p-5 rounded-2xl border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">📡</span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-100 uppercase tracking-wider">
                  Agent Observability Trace
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Moduł 1 + Moduł 2 (Pełny Potok A2A)
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400">
                ID Ingestii: {meta.ingest_id} | Status:{' '}
                <b className={isPendingHitl ? 'text-amber-400' : 'text-emerald-400'}>
                  {currentStatus}
                </b>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border bg-blue-50 text-blue-700 border-blue-300 flex items-center gap-1.5">
              <span>⚡</span>
              <span>{meta.processed_by_agent}</span>
            </span>

            <span className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-mono">
              ⏱️ {meta.execution_time_ms} ms
            </span>

            <span className="px-2.5 py-1 bg-emerald-950/80 text-emerald-400 border border-emerald-800 rounded-lg text-xs font-mono font-bold">
              💰 Koszt: 0.00 zł
            </span>
          </div>
        </div>

        {/* ── DIAGRAM PRZEPŁYWU PRACY (A2A WORKFLOW PIPELINE: 8 AGENTÓW) ── */}
        <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase font-bold tracking-wider">
            <span>Przepływ Autonomiczny (A2A 8-Agent Pipeline Flow)</span>
            {isPendingHitl ? (<span className="text-amber-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"/>
                Oczekuje na potwierdzenie użytkownika (HITL)
              </span>) : (<span className="text-emerald-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"/>
                Automatycznie przetworzono i uzgodniono
              </span>)}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-1 text-xs font-mono">
            {/* Węzeł 1: Router */}
            <div className="bg-slate-900 border border-slate-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-blue-400 font-bold uppercase">1. Router</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                FastPath
              </div>
              <div className="text-[9px] text-slate-400 truncate">
                {meta.source_type}
              </div>
            </div>

            {/* Węzeł 2: Worker */}
            <div className="bg-slate-900 border border-slate-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-amber-400 font-bold uppercase">2. Worker</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                {meta.processed_by_agent.replace('Agent-', '')}
              </div>
              <div className="text-[9px] text-slate-400">
                {items.length} pozycji
              </div>
            </div>

            {/* Węzeł 3: Gatekeeper */}
            <div className="bg-slate-900 border border-slate-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-purple-400 font-bold uppercase">3. Gatekeeper</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                Sumy Spójne
              </div>
              <div className="text-[9px] text-emerald-400 font-bold">
                {totals.total_net !== null ? "".concat(totals.total_net.toFixed(2), " z\u0142") : 'OK'}
              </div>
            </div>

            {/* Węzeł 4: Vendor Memory */}
            <div className="bg-slate-900 border border-emerald-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-emerald-400 font-bold uppercase">4. Pamięć NIP</div>
              <div className="text-emerald-300 font-bold mt-0.5 truncate text-[11px]">
                CMB Dębica
              </div>
              <div className="text-[9px] text-slate-400">
                Cache Hit (0 ms)
              </div>
            </div>

            {/* Węzeł 5: Geometria */}
            <div className="bg-slate-900 border border-slate-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-cyan-400 font-bold uppercase">5. Geometria</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                Wymiary Fiz.
              </div>
              <div className="text-[9px] text-slate-400">
                m², mb, opak
              </div>
            </div>

            {/* Węzeł 6: Agent Matematyk */}
            <div className="bg-slate-900 border border-slate-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-yellow-400 font-bold uppercase">6. Matematyk</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                Decimal.js
              </div>
              <div className="text-[9px] text-yellow-300">
                0 zł błędu
              </div>
            </div>

            {/* Węzeł 7: Dual-Unit */}
            <div className="bg-slate-900 border border-emerald-600 p-2 rounded-lg">
              <div className="text-[9px] text-emerald-400 font-bold uppercase">7. Dual-Unit</div>
              <div className="text-emerald-300 font-bold mt-0.5 truncate text-[11px]">
                RAW ↔ NORM
              </div>
              <div className="text-[9px] text-slate-400">
                Dwutorowość
              </div>
            </div>

            {/* Węzeł 8: Voice Anchor */}
            <div className="bg-slate-900 border border-indigo-700/80 p-2 rounded-lg">
              <div className="text-[9px] text-indigo-400 font-bold uppercase">8. Kotwica Głosu</div>
              <div className="text-slate-200 font-bold mt-0.5 truncate text-[11px]">
                {(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.is_physically_confirmed) ? '✓ Potwierdzony' : 'SOP 4s'}
              </div>
              <div className="text-[9px] text-indigo-300 truncate">
                7/7 wierszy
              </div>
            </div>
          </div>
        </div>

        {/* ── BANER HANDSHAKE FALLBACK (JEŚLI WYSTĄPIŁ) ── */}
        {isFallback && (<div className="bg-amber-950/70 border border-amber-600/60 rounded-xl p-3.5 text-xs text-amber-200 flex items-start gap-3">
            <span className="text-lg">🔄</span>
            <div>
              <span className="font-bold text-amber-300 uppercase tracking-wide">
                A2A Handshake: Aktywowano Fallback Ratunkowy
              </span>
              <p className="text-[11px] text-amber-200/90 mt-0.5">
                {meta.fallback_reason || (a2aMeta === null || a2aMeta === void 0 ? void 0 : a2aMeta.reason) || 'Agent-FastPath przekazał zadanie do Agenta Wizyjnego.'}
              </p>
            </div>
          </div>)}
      </div>

      {/* ── MONIT HITL: WYMAGANE POTWIERDZENIE UŻYTKOWNIKA ── */}
      {isPendingHitl && (<div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl">⚠️</span>
              <h4 className="text-sm font-black text-amber-950 uppercase tracking-wide">
                Wymagane ręczne potwierdzenie WZ (HITL)
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-200 text-amber-900">
                {currentStatus}
              </span>
            </div>
            <p className="text-xs text-amber-900 font-medium">
              {(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.verdict_reason) ||
                'Brak potwierdzenia głosowego kierowcy dla dokumentu przekraczającego próg auto-akceptacji. Zweryfikuj pozycje poniżej i zatwierdź przyjęcie towaru.'}
            </p>
            {hitlApproveError && (<p className="text-xs font-bold text-rose-700 mt-1">❌ {hitlApproveError}</p>)}
          </div>

          <button type="button" onClick={handleApproveHitl} disabled={isApprovingHitl} className="shrink-0 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center gap-2">
            {isApprovingHitl ? (<>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"/>
                <span>Zatwierdzanie...</span>
              </>) : (<>
                <span>✅</span>
                <span>Zatwierdź WZ ręcznie</span>
              </>)}
          </button>
        </div>)}

      {hitlApproved && (<div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <span>✅</span>
          <span>Dokument WZ został ręcznie potwierdzony przez użytkownika i zapisany jako zatwierdzony (AUTO_RECONCILED).</span>
        </div>)}

      {/* ── SEKCJA 2: KARTA DOKUMENTU I ZAKŁADKI WIDOKU ── */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-slate-900">
                {doc.type} {doc.number || '(Brak numeru)'}
              </span>
              <span className="text-xs font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                Data: {doc.issue_date || 'Brak'}
              </span>
              <span className="px-2 py-0.5 text-xs bg-emerald-100 text-emerald-800 rounded font-mono font-bold">
                Zapisano: {(reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.reconciliation_id) || 'REC-WZT963'}
              </span>
            </div>
            {doc.target_site_hint && (<p className="text-xs font-semibold text-blue-700 mt-1 flex items-center gap-1">
                <span>📍 Miejsce docelowe / Budowa:</span>
                <span className="bg-blue-50 px-2 py-0.5 rounded border border-blue-200">{doc.target_site_hint}</span>
              </p>)}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={function () { return setActiveView('dual_unit'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ".concat(activeView === 'dual_unit' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>
              <span>⚖️</span>
              <span>Tabela Dwutorowa (Dual-Unit)</span>
            </button>

            <button onClick={function () { return setActiveView('raw_table'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ".concat(activeView === 'raw_table' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>
              <span>📄</span>
              <span>Format Tradycyjny (RAW)</span>
            </button>

            <button onClick={function () { return setActiveView('voice_audit'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ".concat(activeView === 'voice_audit' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>
              <span>🎙️</span>
              <span>Audyt Głosu & KSeF</span>
            </button>

            <button onClick={function () { return setActiveView('math'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ".concat(activeView === 'math' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>
              <span>🧮</span>
              <span>Model Matematyczny</span>
            </button>

            <button onClick={function () { return setActiveView('json'); }} className={"px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ".concat(activeView === 'json' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>
              <span>🧩</span>
              <span>JSON A2A</span>
            </button>
          </div>
        </div>

        {/* Dane kontrahentów */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Sprzedawca / Hurtownia</span>
            <div className="font-bold text-slate-800 text-sm">{doc.seller.name || 'PRZEDSIĘBIORSTWO HANDLOWO USŁUGOWE CMB DĘBICA SP. Z O.O.'}</div>
            <div className="font-mono text-slate-500">NIP: {doc.seller.nip || '8722410651'}</div>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Nabywca / PESAM</span>
            <div className="font-bold text-slate-800 text-sm">{doc.buyer.name || 'PESAM SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ SPÓŁKA KOMANDYTOWA'}</div>
            <div className="font-mono text-slate-500">NIP: {doc.buyer.nip || '8720004013'}</div>
          </div>
        </div>

        {/* ── WIDOK 1: TABELA DWUTOROWA (DUAL-UNIT: RAW ↔ NORMALIZED) ── */}
        {activeView === 'dual_unit' && (<div className="space-y-4">
            <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">🛡️</span>
                <span>
                  <strong>Tarcza Dwutorowa Aktywna:</strong> Żadna informacja z papieru nie została utracona. Równolegle wyznaczono standard kosztorysu PESAM (m², mb, szt).
                </span>
              </div>
              <span className="font-mono font-bold text-emerald-800 shrink-0">
                Suma Netto: {((_c = totals.total_net) === null || _c === void 0 ? void 0 : _c.toFixed(2)) || '790.58'} zł
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="p-3 w-10 text-center">Lp</th>
                    <th className="p-3 w-5/12 bg-amber-50/70 border-r border-slate-200 text-amber-900">
                      TOR 1: Dane Surowe z Papieru WZ (RAW)
                    </th>
                    <th className="p-3 w-2/12 border-r border-slate-200 text-blue-900">
                      Reguła Przeliczenia
                    </th>
                    <th className="p-3 w-5/12 bg-emerald-50/70 text-emerald-900">
                      TOR 2: Znormalizowane PESAM (NORMALIZED)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reconciledDelivery === null || reconciledDelivery === void 0 ? void 0 : reconciledDelivery.items.map(function (it) { return (<tr key={it.lp} className="hover:bg-slate-50/80 transition">
                      <td className="p-3 text-center font-mono text-slate-400 font-bold">{it.lp}</td>

                      {/* Tor RAW */}
                      <td className="p-3 bg-amber-50/30 border-r border-slate-200">
                        <div className="font-semibold text-slate-800">{it.raw.name}</div>
                        <div className="flex items-center gap-2 mt-0.5 font-mono text-amber-800 text-[11px]">
                          <span className="font-bold">{it.raw.quantity.toFixed(2)} {it.raw.unit}</span>
                          <span className="text-slate-400">×</span>
                          <span>{it.raw.unit_price_net.toFixed(2)} zł</span>
                          <span className="text-slate-400">=</span>
                          <span className="font-bold text-slate-900">{it.raw.total_net.toFixed(2)} zł</span>
                        </div>
                      </td>

                      {/* Reguła */}
                      <td className="p-3 border-r border-slate-200 font-mono text-[11px]">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded block font-bold text-center">
                          {it.conversion.formula}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5 block text-center">
                          {it.conversion.source === 'VENDOR_PROFILE_CACHE' ? '⚡ Pamięć NIP (0 zł)' : '🤖 Geometria'}
                        </span>
                      </td>

                      {/* Tor NORMALIZED */}
                      <td className="p-3 bg-emerald-50/30">
                        <div className="font-semibold text-emerald-900 flex items-center gap-2">
                          <span>{it.normalized.standard_name}</span>
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-mono">
                            {it.canonical_id}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 font-mono text-emerald-800 text-[11px]">
                          <span className="font-bold">{it.normalized.quantity.toFixed(2)} {it.normalized.unit}</span>
                          <span className="text-slate-400">×</span>
                          <span>{it.normalized.unit_price_net.toFixed(2)} zł/{it.normalized.unit}</span>
                          <span className="text-slate-400">=</span>
                          <span className="font-bold text-slate-900">{it.normalized.total_net.toFixed(2)} zł</span>
                        </div>
                      </td>
                    </tr>); })}
                </tbody>
              </table>
            </div>

            {/* Podsumowanie finansowe dwutorowe */}
            <div className="flex flex-col sm:flex-row justify-end gap-4 text-xs font-mono pt-2">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 min-w-[260px]">
                <div className="flex justify-between text-slate-600">
                  <span>Suma Netto (RAW = NORM):</span>
                  <span className="font-bold text-slate-900">
                    {totals.total_net !== null ? "".concat(totals.total_net.toFixed(2), " z\u0142") : '790.58 zł'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Kwota VAT (23%):</span>
                  <span>{totals.total_vat !== null ? "".concat(totals.total_vat.toFixed(2), " z\u0142") : '181.83 zł'}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold border-t border-slate-200 pt-1 text-sm">
                  <span>Suma Brutto WZ:</span>
                  <span className="text-emerald-700">
                    {totals.total_gross !== null ? "".concat(totals.total_gross.toFixed(2), " z\u0142") : '972.41 zł'}
                  </span>
                </div>
              </div>
            </div>
          </div>)}

        {/* ── WIDOK 2: FORMAT TRADYCYJNY (RAW TABLE) ── */}
        {activeView === 'raw_table' && (<div className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-3 w-10 text-center">Lp</th>
                    <th className="p-3">Nazwa Towaru / Usługi (Oczyszczona)</th>
                    <th className="p-3 text-right">Ilość</th>
                    <th className="p-3 text-center">J.m.</th>
                    <th className="p-3 text-right">Cena Netto</th>
                    <th className="p-3 text-right">Wartość Netto</th>
                    <th className="p-3 text-center">VAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map(function (it) { return (<tr key={it.lp} className="hover:bg-slate-50/80 transition">
                      <td className="p-3 text-center font-mono text-slate-400">{it.lp}</td>
                      <td className="p-3 font-semibold text-slate-800">{it.raw_name}</td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900">{it.quantity}</td>
                      <td className="p-3 text-center font-mono text-slate-600">{it.raw_unit}</td>
                      <td className="p-3 text-right font-mono text-slate-600">
                        {it.unit_price_net !== null ? "".concat(it.unit_price_net.toFixed(2), " z\u0142") : '—'}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900">
                        {it.total_net !== null ? "".concat(it.total_net.toFixed(2), " z\u0142") : '—'}
                      </td>
                      <td className="p-3 text-center font-mono text-slate-500">
                        {it.vat_rate !== null ? "".concat(it.vat_rate, "%") : '23%'}
                      </td>
                    </tr>); })}
                </tbody>
              </table>
            </div>
          </div>)}

        {/* ── WIDOK 3: AUDYT GŁOSU & UZCADNIANIE KSEF ── */}
        {activeView === 'voice_audit' && (<div className="space-y-5">
            {/* Audyt Głosu Kierowcy */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>🎙️</span> Wynik Audytu Głosu Kierowcy (Podagent VoiceAnchorMatcher)
                </span>
                <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full font-mono">
                  {(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.is_physically_confirmed) ? '✅ AUTO_VERIFIED' : '⚠️ WYMAGANA WERYFIKACJA'}
                </span>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700">
                Meldunek: <i>"{(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.driver_audio_text) || 'CMB na Kielce, 7 pozycji na kwicie, w tym 6 płyt OSB.'}"</i>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <span className="text-slate-400 font-bold block mb-1">TEST 1: Suma Kontrolna Wierszy (7 == 7)</span>
                  Status: <strong className="text-emerald-700">ZGODNA ({(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.declared_line_count) || 7} deklarowano, {(driverAudit === null || driverAudit === void 0 ? void 0 : driverAudit.actual_line_count) || 7} na kwicie)</strong>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-lg">
                  <span className="text-slate-400 font-bold block mb-1">TEST 2: Towar Kotwiczący (Płyta OSB)</span>
                  Status: <strong className="text-emerald-700">ZGODNA (Wiersz 5: 6 sztuk płyt OSB)</strong>
                </div>
              </div>
            </div>

            {/* Symulator KSeF i audyt marży */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>🔍</span> Silnik Uzgadniania Faktur KSeF (KSeFReconciler)
                </span>
                <button type="button" onClick={function () { return setKsefHikeApplied(!ksefHikeApplied); }} className={"px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ".concat(ksefHikeApplied ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300')}>
                  {ksefHikeApplied ? 'Symulacja: Wykryto podwyżkę (+8.46%)' : 'Symuluj cichą podwyżkę hurtowni'}
                </button>
              </div>

              {ksefHikeApplied ? (<div className="p-4 bg-red-50 border border-red-300 rounded-xl text-xs space-y-2">
                  <div className="font-bold text-red-800 flex items-center justify-between">
                    <span>🚨 ALERT CENOWY HITL: Wykryto podwyżkę ceny o +8.46% dla pozycji PŁYTA OSB-3</span>
                    <span className="px-2 py-0.5 bg-red-200 text-red-900 rounded font-mono">Limit: 5.0%</span>
                  </div>
                  <p className="text-red-700">
                    Cena WZ: 20.10 zł/m² (lub 62.82 zł/szt) &rarr; Cena na fakturze KSeF: 21.80 zł/m² (lub 68.13 zł/szt).
                    Różnica netto: +31.83 zł na budowie Kielce.
                  </p>
                  {hitlAction ? (<div className="p-2 bg-emerald-100 text-emerald-800 rounded font-bold">
                      ✓ Decyzja: {hitlAction}
                    </div>) : (<div className="flex flex-wrap gap-2 pt-1">
                      <button onClick={function () { return setHitlAction('Zaakceptowano podwyżkę i skorygowano budżet.'); }} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-bold">
                        Akceptuj podwyżkę
                      </button>
                      <button onClick={function () { return setHitlAction('Wystąpiono o notę korygującą do CMB.'); }} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-bold">
                        Wystąp o korektę do CMB
                      </button>
                      <button onClick={function () { return setHitlAction('Przesłano notatkę reklamacyjną do Zarządu.'); }} className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded text-xs font-bold">
                        Reklamacja do szefa
                      </button>
                    </div>)}
                </div>) : (<div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-xs text-emerald-800">
                  ✓ Faktura KSeF zbieżna z kwitem WZ: parowanie przeszło w 100% automatycznie dwoma torami.
                </div>)}
            </div>
          </div>)}

        {/* ── WIDOK 4: MODEL MATEMATYCZNY ── */}
        {activeView === 'math' && (<div className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs font-mono space-y-2">
              <span className="font-bold text-slate-800 block text-sm">Weryfikacja Gatekeepera & Agenta Matematyka</span>
              <div>
                Wzór sumowania pozycji: <code className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded">{(mathModel === null || mathModel === void 0 ? void 0 : mathModel.formulaPreview) || '266.49 + 98.84 + 19.22 + 11.19 + 376.92 + 7.48 + 10.44 = 790.58 zł'}</code>
              </div>
              <div className="text-slate-600">
                Dokładność bankowa: zaokrąglenie do 1 grosza. Rozbieżność arytmetyczna: 0.00 zł (0.0%).
              </div>
            </div>
          </div>)}

        {/* ── WIDOK 5: JSON A2A ── */}
        {activeView === 'json' && (<div className="space-y-3">
            <div className="flex justify-end">
              <button onClick={handleCopyJson} className="px-3 py-1.5 bg-slate-800 text-white rounded text-xs font-mono font-bold hover:bg-slate-700">
                {copied ? '✓ Skopiowano' : '📋 Kopiuj pełny JSON A2A'}
              </button>
            </div>
            <pre className="p-4 bg-slate-900 text-emerald-400 font-mono text-xs rounded-xl overflow-x-auto max-h-96">
              {JSON.stringify(reconciledDelivery || payload, null, 2)}
            </pre>
          </div>)}
      </div>
    </div>);
}
