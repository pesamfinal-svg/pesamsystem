// src/app/(dashboard)/dashboard/site-expenses-approvals/page.tsx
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
exports.default = SiteExpensesApprovalsPage;
var react_1 = require("react");
var navigation_1 = require("next/navigation");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var permissions_1 = require("@/lib/auth/permissions");
var BiuroOriginalViewer_1 = require("@/components/biuro/BiuroOriginalViewer");
var CATEGORIES = ['NAPRAWA', 'MATERIAL', 'PALIWO', 'NARZĘDZIA', 'INNE'];
function SiteExpensesApprovalsPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)([]), expenses = _a[0], setExpenses = _a[1];
    var _b = (0, react_1.useState)(true), loading = _b[0], setLoading = _b[1];
    var _c = (0, react_1.useState)('PENDING'), activeTab = _c[0], setActiveTab = _c[1];
    var _d = (0, react_1.useState)('ALL'), siteFilter = _d[0], setSiteFilter = _d[1];
    var _e = (0, react_1.useState)(null), originalViewer = _e[0], setOriginalViewer = _e[1];
    // Edycja inline per ID
    var _f = (0, react_1.useState)({}), edits = _f[0], setEdits = _f[1];
    var _g = (0, react_1.useState)(null), processingId = _g[0], setProcessingId = _g[1];
    var canAccess = user
        ? (0, permissions_1.hasPermission)('manageSiteExpenses', user.rolePermissions, user.permissionOverrides) ||
            (0, permissions_1.hasPermission)('wzApproveDelivery', user.rolePermissions, user.permissionOverrides) ||
            (0, permissions_1.hasPermission)('manageProjectCloseouts', user.rolePermissions, user.permissionOverrides)
        : false;
    (0, react_1.useEffect)(function () {
        if (user && !canAccess) {
            router.push('/dashboard');
        }
    }, [user, canAccess, router]);
    var fetchExpenses = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var res, json, list, nextEdits, _i, list_1, item, err_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    setLoading(true);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/site-expenses')];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _b.sent();
                    if (json.success && Array.isArray(json.data)) {
                        list = json.data;
                        setExpenses(list);
                        nextEdits = {};
                        for (_i = 0, list_1 = list; _i < list_1.length; _i++) {
                            item = list_1[_i];
                            nextEdits[item.id] = {
                                title: item.title || '',
                                category: item.category || 'NAPRAWA',
                                amount: String((_a = item.amount) !== null && _a !== void 0 ? _a : 0),
                                rejectedReason: item.rejectedReason || '',
                            };
                        }
                        setEdits(nextEdits);
                    }
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _b.sent();
                    console.error('Błąd pobierania site_expenses:', err_1);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); }, []);
    (0, react_1.useEffect)(function () {
        if (user && canAccess) {
            void fetchExpenses();
        }
    }, [user, canAccess, fetchExpenses]);
    var uniqueSites = (0, react_1.useMemo)(function () {
        var map = new Map();
        for (var _i = 0, expenses_1 = expenses; _i < expenses_1.length; _i++) {
            var e = expenses_1[_i];
            if (e.siteId)
                map.set(e.siteId, e.siteName || e.siteId);
        }
        return Array.from(map.entries()).map(function (_a) {
            var id = _a[0], name = _a[1];
            return ({ id: id, name: name });
        });
    }, [expenses]);
    var filteredExpenses = (0, react_1.useMemo)(function () {
        return expenses.filter(function (e) {
            if (siteFilter !== 'ALL' && e.siteId !== siteFilter)
                return false;
            var st = e.approval_status || 'APPROVED';
            if (activeTab === 'PENDING')
                return st === 'PENDING_CONSERVATOR';
            if (activeTab === 'APPROVED')
                return st === 'APPROVED';
            if (activeTab === 'REJECTED')
                return st === 'REJECTED';
            return true;
        });
    }, [expenses, activeTab, siteFilter]);
    var pendingCount = (0, react_1.useMemo)(function () { return expenses.filter(function (e) { return e.approval_status === 'PENDING_CONSERVATOR'; }).length; }, [expenses]);
    var actorName = user
        ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || 'Konserwator'
        : 'Konserwator';
    var handleDecision = function (exp, action) { return __awaiter(_this, void 0, void 0, function () {
        var draft, res, json, err_2;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    draft = edits[exp.id] || {
                        title: exp.title,
                        category: exp.category,
                        amount: String((_a = exp.amount) !== null && _a !== void 0 ? _a : 0),
                        rejectedReason: '',
                    };
                    setProcessingId(exp.id);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, fetch('/api/site-expenses', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                id: exp.id,
                                action: action,
                                title: draft.title,
                                category: draft.category,
                                amount: Math.max(0, parseFloat(draft.amount) || 0),
                                rejectedReason: draft.rejectedReason,
                                actorUid: (user === null || user === void 0 ? void 0 : user.uid) || '',
                                actorName: actorName,
                            }),
                        })];
                case 2:
                    res = _b.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _b.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Błąd zapisu decyzji.');
                    }
                    return [4 /*yield*/, fetchExpenses()];
                case 4:
                    _b.sent();
                    return [3 /*break*/, 7];
                case 5:
                    err_2 = _b.sent();
                    alert((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || 'Nie udało się zapisać decyzji.');
                    return [3 /*break*/, 7];
                case 6:
                    setProcessingId(null);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    var handleDelete = function (exp) { return __awaiter(_this, void 0, void 0, function () {
        var res, json, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("Czy na pewno chcesz trwale usun\u0105\u0107 wpis \"".concat(exp.title, "\"?")))
                        return [2 /*return*/];
                    setProcessingId(exp.id);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 5, 6, 7]);
                    return [4 /*yield*/, fetch("/api/site-expenses?id=".concat(encodeURIComponent(exp.id)), {
                            method: 'DELETE',
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    json = _a.sent();
                    if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się usunąć wpisu.');
                    }
                    return [4 /*yield*/, fetchExpenses()];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 7];
                case 5:
                    err_3 = _a.sent();
                    alert((err_3 === null || err_3 === void 0 ? void 0 : err_3.message) || 'Błąd usuwania wpisu.');
                    return [3 /*break*/, 7];
                case 6:
                    setProcessingId(null);
                    return [7 /*endfinally*/];
                case 7: return [2 /*return*/];
            }
        });
    }); };
    if (!canAccess) {
        return <div className="p-8 text-center text-slate-500">Sprawdzanie uprawnień...</div>;
    }
    return (<div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
        <div>
          <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
            <span>🧾</span> Akceptacja Paragonów i Kosztów Napraw (Konserwator / Magazyn)
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Zatwierdzenie dolicza koszt do rozliczenia budowy. Odrzucenie wyłącza wydatek z kosztów napraw budowy, ale{' '}
            <strong className="text-amber-300">NIE blokuje dokumentów WZ ani Faktur w Biurze Moniki</strong>.
          </p>
        </div>

        <button type="button" onClick={function () { return void fetchExpenses(); }} className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-black border border-slate-700 shrink-0 cursor-pointer">
          🔄 Odśwież
        </button>
      </div>

      {/* Filtry i zakładki */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'PENDING', label: "\u23F3 Oczekuj\u0105ce (".concat(pendingCount, ")") },
            { id: 'APPROVED', label: '✅ Zaakceptowane' },
            { id: 'REJECTED', label: '❌ Odrzucone' },
            { id: 'ALL', label: 'Wszystkie' },
        ].map(function (tab) { return (<button key={tab.id} type="button" onClick={function () { return setActiveTab(tab.id); }} className={"px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ".concat(activeTab === tab.id
                ? 'bg-slate-900 text-white shadow'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>
              {tab.label}
            </button>); })}
        </div>

        <select value={siteFilter} onChange={function (e) { return setSiteFilter(e.target.value); }} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
          <option value="ALL">Wszystkie budowy</option>
          {uniqueSites.map(function (s) { return (<option key={s.id} value={s.id}>
              {s.name}
            </option>); })}
        </select>
      </div>

      {/* Lista wpisów */}
      {loading ? (<div className="p-12 text-center text-slate-500 text-sm font-bold">
          Ładowanie paragonów i napraw...
        </div>) : filteredExpenses.length === 0 ? (<div className="p-12 text-center bg-white border border-dashed border-slate-300 rounded-2xl text-slate-500 text-sm">
          Brak wpisów w tej zakładce.
        </div>) : (<div className="space-y-4">
          {filteredExpenses.map(function (exp) {
                var _a, _b;
                var draft = edits[exp.id] || {
                    title: exp.title || '',
                    category: exp.category || 'NAPRAWA',
                    amount: String((_a = exp.amount) !== null && _a !== void 0 ? _a : 0),
                    rejectedReason: exp.rejectedReason || '',
                };
                var status = exp.approval_status || 'APPROVED';
                var isPending = status === 'PENDING_CONSERVATOR';
                return (<div key={exp.id} className={"bg-white border rounded-2xl p-5 shadow-sm space-y-4 ".concat(isPending
                        ? 'border-amber-300'
                        : status === 'REJECTED'
                            ? 'border-rose-200 bg-rose-50/20'
                            : 'border-emerald-200')}>
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                        📍 {exp.siteName || exp.siteId}
                      </span>
                      <span className={"text-[11px] font-black px-2.5 py-0.5 rounded-full ".concat(status === 'PENDING_CONSERVATOR'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300')}>
                        {status === 'PENDING_CONSERVATOR'
                        ? '⏳ Oczekuje na akceptację konserwatora'
                        : status === 'REJECTED'
                            ? '❌ Odrzucone przez konserwatora'
                            : '✅ Zaakceptowane przez konserwatora'}
                      </span>
                      {exp.source_type && (<span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          {exp.source_type === 'PARAGON' ? '🧾 Paragon' : "\uD83D\uDD27 ".concat(exp.source_type)}
                        </span>)}
                      {exp.linked_doc_no && (<span className="text-xs font-mono font-bold text-blue-700">
                          Dok: {exp.linked_doc_no}
                        </span>)}
                    </div>

                    <div className="text-xs text-slate-500">
                      📅 Data: <strong>{exp.date || '-'}</strong> • 🏪 Sprzedawca:{' '}
                      <strong>{exp.vendor_name || 'Nie podano'}</strong> • 👤 Zgłosił:{' '}
                      <strong>{exp.reportedByName || 'Kierowca'}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {((_b = exp.source_file) === null || _b === void 0 ? void 0 : _b.storage_path) && (<button type="button" onClick={function () {
                            return setOriginalViewer({
                                storagePath: exp.source_file.storage_path,
                                fileName: exp.source_file.file_name,
                                mimeType: exp.source_file.mime_type,
                                title: "".concat(exp.siteName, " \u2014 ").concat(exp.linked_doc_no || exp.title),
                            });
                        }} className="px-3.5 py-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 text-xs font-black text-blue-800 cursor-pointer transition">
                        👁️ Podgląd WZ / Faktury / Paragonu
                      </button>)}

                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-mono text-sm font-black text-slate-900">
                      {exp.awaiting_amount || !exp.amount
                        ? 'Oczekuje na kwotę z KSeF'
                        : "".concat(Number(exp.amount).toFixed(2), " z\u0142")}
                    </div>
                  </div>
                </div>

                {exp.notes && (<div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                    💬 <strong>Notatka kierowcy:</strong> {exp.notes}
                  </div>)}

                {Array.isArray(exp.items_preview) && exp.items_preview.length > 0 && (<div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-[11px] font-black text-slate-500 uppercase mb-1.5">
                      Pozycje z dokumentu ({exp.items_preview.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-700">
                      {exp.items_preview.map(function (it, idx) { return (<div key={idx} className="truncate">
                          • {it.name}{' '}
                          {it.quantity != null ? "(".concat(it.quantity, " ").concat(it.unit || 'szt', ")") : ''}
                        </div>); })}
                    </div>
                  </div>)}

                {/* Edycja pól przed decyzją */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Opis / Tytuł
                    </label>
                    <input type="text" value={draft.title} onChange={function (e) {
                        return setEdits(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[exp.id] = __assign(__assign({}, draft), { title: e.target.value }), _a)));
                        });
                    }} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900"/>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kategoria
                    </label>
                    <select value={draft.category} onChange={function (e) {
                        return setEdits(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[exp.id] = __assign(__assign({}, draft), { category: e.target.value }), _a)));
                        });
                    }} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white">
                      {CATEGORIES.map(function (c) { return (<option key={c} value={c}>
                          {c}
                        </option>); })}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kwota (PLN)
                    </label>
                    <input type="number" step="0.01" value={draft.amount} onChange={function (e) {
                        return setEdits(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[exp.id] = __assign(__assign({}, draft), { amount: e.target.value }), _a)));
                        });
                    }} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900"/>
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <button type="button" disabled={processingId === exp.id} onClick={function () { return void handleDecision(exp, 'UPDATE'); }} className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                      💾 Zapisz zmiany
                    </button>
                  </div>
                </div>

                {/* Przyciski decyzji + powód odrzucenia */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <input type="text" value={draft.rejectedReason} onChange={function (e) {
                        return setEdits(function (prev) {
                            var _a;
                            return (__assign(__assign({}, prev), (_a = {}, _a[exp.id] = __assign(__assign({}, draft), { rejectedReason: e.target.value }), _a)));
                        });
                    }} placeholder="Opcjonalny powód odrzucenia (np. koszt prywatny / pomyłka)..." className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700"/>

                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" disabled={processingId === exp.id} onClick={function () { return void handleDecision(exp, 'APPROVE'); }} className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow cursor-pointer disabled:opacity-50">
                      ✅ Zatwierdź (Dolicz do kosztów budowy)
                    </button>
                    <button type="button" disabled={processingId === exp.id} onClick={function () { return void handleDecision(exp, 'REJECT'); }} className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow cursor-pointer disabled:opacity-50">
                      ❌ Odrzuć
                    </button>
                    <button type="button" disabled={processingId === exp.id} onClick={function () { return void handleDelete(exp); }} className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-black cursor-pointer disabled:opacity-50" title="Usuń trwale z bazy">
                      🗑️ Usuń
                    </button>
                  </div>
                </div>
              </div>);
            })}
        </div>)}

      <BiuroOriginalViewer_1.default target={originalViewer} onClose={function () { return setOriginalViewer(null); }}/>
    </div>);
}
