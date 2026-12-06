// src/app/(dashboard)/dashboard/co2/page.tsx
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
exports.default = CO2ModulePage;
var react_1 = require("react");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var co2_calculator_1 = require("@/lib/co2/co2-calculator");
function CO2ModulePage() {
    var _this = this;
    var _a = (0, react_1.useState)("register"), activeTab = _a[0], setActiveTab = _a[1];
    var _b = (0, react_1.useState)([]), rawProtocols = _b[0], setRawProtocols = _b[1];
    var _c = (0, react_1.useState)([]), sites = _c[0], setSites = _c[1];
    var _d = (0, react_1.useState)(true), loading = _d[0], setLoading = _d[1];
    var _e = (0, react_1.useState)(""), searchTerm = _e[0], setSearchTerm = _e[1];
    var _f = (0, react_1.useState)(true), filterWasteOnly = _f[0], setFilterWasteOnly = _f[1];
    var _g = (0, react_1.useState)(null), expandedProtocolId = _g[0], setExpandedProtocolId = _g[1];
    // Widełki i parametry kosztowe (widełki 55 - 150 EUR/t wskazane przez użytkownika)
    var _h = (0, react_1.useState)(co2_calculator_1.CO2_COST_PARAMS.defaultMinEurPerTon), minEurPerTon = _h[0], setMinEurPerTon = _h[1];
    var _j = (0, react_1.useState)(co2_calculator_1.CO2_COST_PARAMS.defaultMaxEurPerTon), maxEurPerTon = _j[0], setMaxEurPerTon = _j[1];
    var _k = (0, react_1.useState)(co2_calculator_1.CO2_COST_PARAMS.defaultEurToPlnRate), eurToPlnRate = _k[0], setEurToPlnRate = _k[1];
    var _l = (0, react_1.useState)(co2_calculator_1.CO2_GLOBAL_PARAMS.defaultFleetVehicleFuelConsumptionLPer100km), fuelConsumption = _l[0], setFuelConsumption = _l[1];
    var _m = (0, react_1.useState)(co2_calculator_1.CO2_GLOBAL_PARAMS.defaultConstructionDistanceKm), defaultDistance = _m[0], setDefaultDistance = _m[1];
    var _o = (0, react_1.useState)('mass'), allocationMethod = _o[0], setAllocationMethod = _o[1];
    // Stan symulatora szybkiego przeliczenia
    var _p = (0, react_1.useState)("Gruz betonowy (kawałki)"), simName = _p[0], setSimName = _p[1];
    var _q = (0, react_1.useState)(1000), simQuantity = _q[0], setSimQuantity = _q[1];
    var _r = (0, react_1.useState)("kg"), simUnit = _r[0], setSimUnit = _r[1];
    var _s = (0, react_1.useState)(100), simDistance = _s[0], setSimDistance = _s[1];
    var _t = (0, react_1.useState)("util_beton_skladowisko"), simMethodKey = _t[0], setSimMethodKey = _t[1];
    // Pobieranie protokołów i budów z Firestore
    var fetchData = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var sitesSnap, sitesList, q, snap, loaded, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                case 2:
                    sitesSnap = _a.sent();
                    sitesList = sitesSnap.docs.map(function (d) { return ({
                        id: d.id,
                        name: d.data().name || "Bez nazwy",
                        location: d.data().location || ""
                    }); });
                    setSites(sitesList);
                    q = (0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "protocols"), (0, firestore_1.orderBy)("createdAt", "desc"), (0, firestore_1.limit)(150));
                    return [4 /*yield*/, (0, firestore_1.getDocs)(q)];
                case 3:
                    snap = _a.sent();
                    loaded = snap.docs.map(function (doc) {
                        var _a;
                        var d = doc.data();
                        return {
                            id: doc.id,
                            documentNumber: d.documentNumber || d.number || doc.id,
                            sourceSiteName: d.sourceSiteName || d.sourceName || d.destinationName || "Brak nazwy budowy",
                            sourceId: d.sourceId,
                            createdAt: typeof d.createdAt === "string" ? d.createdAt : (((_a = d.createdAt) === null || _a === void 0 ? void 0 : _a.toDate) ? d.createdAt.toDate().toISOString() : ""),
                            documentDate: d.documentDate || "",
                            items: Array.isArray(d.items) ? d.items.map(function (it) { return ({
                                id: it.id || it.inventoryId,
                                name: it.name || "Pozycja bez nazwy",
                                quantity: Number(it.quantity) || 1,
                                receivedQty: typeof it.receivedQty === "number" ? Number(it.receivedQty) : undefined,
                                unit: it.unit || "szt.",
                                notes: it.notes || "",
                                condition: it.condition || "",
                                category: it.category || "",
                                subcategory: it.subcategory || "",
                                finalStatus: it.finalStatus || "",
                                isWaste: Boolean(it.isWaste || it.inventoryNumber === "ODPAD"),
                                isResidual: Boolean(it.isResidual || it.inventoryNumber === "RESZTKI"),
                                inventoryNumber: it.inventoryNumber || "",
                                disposalMethodKey: it.disposalMethodKey
                            }); }) : []
                        };
                    });
                    setRawProtocols(loaded);
                    return [3 /*break*/, 6];
                case 4:
                    err_1 = _a.sent();
                    console.error("Błąd podczas pobierania protokołów do modułu CO2:", err_1);
                    return [3 /*break*/, 6];
                case 5:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); }, []);
    (0, react_1.useEffect)(function () {
        fetchData();
    }, [fetchData]);
    // Przeliczenie podsumowań CO2 dla wszystkich protokołów z aktualnymi parametrami
    var calculatedSummaries = (0, react_1.useMemo)(function () {
        return rawProtocols.map(function (protocol) {
            return (0, co2_calculator_1.calculateProtocolCo2Summary)(protocol, defaultDistance, {
                minEurPerTon: minEurPerTon,
                maxEurPerTon: maxEurPerTon,
                eurToPln: eurToPlnRate,
                fuelLPer100km: fuelConsumption,
                allocationMethod: allocationMethod
            });
        });
    }, [rawProtocols, defaultDistance, minEurPerTon, maxEurPerTon, eurToPlnRate, fuelConsumption, allocationMethod]);
    // Filtrowanie listy protokołów
    var filteredSummaries = (0, react_1.useMemo)(function () {
        return calculatedSummaries.filter(function (summary) {
            // Filtr tylko odpady/resztki
            if (filterWasteOnly && !summary.hasResiduals) {
                return false;
            }
            // Filtr szukania
            if (searchTerm.trim()) {
                var term_1 = searchTerm.toLowerCase();
                var matchesNumber = summary.protocolNumber.toLowerCase().includes(term_1);
                var matchesSite = summary.siteName.toLowerCase().includes(term_1);
                var matchesItems = summary.itemDetails.some(function (it) { return it.itemName.toLowerCase().includes(term_1); });
                if (!matchesNumber && !matchesSite && !matchesItems)
                    return false;
            }
            return true;
        });
    }, [calculatedSummaries, filterWasteOnly, searchTerm]);
    // KPI Agregaty
    var kpiData = (0, react_1.useMemo)(function () {
        var totalWeightKg = 0;
        var totalReuseKg = 0;
        var totalWasteKg = 0;
        var totalDisposalCo2Kg = 0;
        var totalCo2Kg = 0;
        var totalSavedCo2Kg = 0;
        var totalMinEur = 0;
        var totalMaxEur = 0;
        var totalMinPln = 0;
        var totalMaxPln = 0;
        for (var _i = 0, filteredSummaries_1 = filteredSummaries; _i < filteredSummaries_1.length; _i++) {
            var s = filteredSummaries_1[_i];
            totalWeightKg += s.totalEstimatedWeightKg;
            totalReuseKg += s.totalReuseWeightKg;
            totalWasteKg += s.totalWasteWeightKg;
            totalDisposalCo2Kg += s.disposalCo2Kg;
            totalCo2Kg += s.totalCo2EmissionKg;
            totalSavedCo2Kg += s.totalCo2SavedKg;
            totalMinEur += s.costs.minEur;
            totalMaxEur += s.costs.maxEur;
            totalMinPln += s.costs.minPln;
            totalMaxPln += s.costs.maxPln;
        }
        return {
            totalWeightKg: totalWeightKg,
            totalReuseKg: Number(totalReuseKg.toFixed(2)),
            totalWasteKg: Number(totalWasteKg.toFixed(2)),
            totalDisposalCo2Kg: Number(totalDisposalCo2Kg.toFixed(3)),
            totalWeightTonnes: Number((totalWeightKg / 1000).toFixed(2)),
            totalCo2Kg: Number(totalCo2Kg.toFixed(2)),
            totalCo2Tonnes: Number((totalCo2Kg / 1000).toFixed(3)),
            totalSavedCo2Kg: Number(totalSavedCo2Kg.toFixed(2)),
            totalMinEur: Number(totalMinEur.toFixed(2)),
            totalMaxEur: Number(totalMaxEur.toFixed(2)),
            totalMinPln: Number(totalMinPln.toFixed(2)),
            totalMaxPln: Number(totalMaxPln.toFixed(2))
        };
    }, [filteredSummaries]);
    // Obliczenia symulatora na żywo
    var simResults = (0, react_1.useMemo)(function () {
        var itemWeightKg = (0, co2_calculator_1.estimateItemWeightKg)({
            name: simName,
            quantity: simQuantity,
            unit: simUnit
        });
        var transportCo2 = (0, co2_calculator_1.calculateTransportCo2)(simDistance, fuelConsumption);
        var isReuse = simMethodKey === "reuse_magazyn";
        var disposalCo2 = 0;
        var savedCo2 = 0;
        if (isReuse) {
            disposalCo2 = 0;
            savedCo2 = Number(((itemWeightKg / 1000) * co2_calculator_1.REUSE_CO2_SAVINGS_KG_PER_TONNE).toFixed(3));
        }
        else {
            disposalCo2 = (0, co2_calculator_1.calculateDisposalCo2)(itemWeightKg, simMethodKey);
        }
        var totalCo2 = Number((transportCo2 + disposalCo2).toFixed(3));
        var costs = (0, co2_calculator_1.calculateCo2Cost)(totalCo2, minEurPerTon, maxEurPerTon, eurToPlnRate);
        return {
            weightKg: itemWeightKg,
            transportCo2: transportCo2,
            disposalCo2: disposalCo2,
            totalCo2: totalCo2,
            savedCo2: savedCo2,
            isReuse: isReuse,
            costs: costs
        };
    }, [simName, simQuantity, simUnit, simDistance, simMethodKey, fuelConsumption, minEurPerTon, maxEurPerTon, eurToPlnRate]);
    // Zastosowanie szablonu w symulatorze
    var applyTemplate = function (name, qty, unit, methodKey, distanceKm) {
        if (distanceKm === void 0) { distanceKm = 80; }
        setSimName(name);
        setSimQuantity(qty);
        setSimUnit(unit);
        setSimMethodKey(methodKey);
        setSimDistance(distanceKm);
    };
    return (<div className="flex-1 overflow-y-auto bg-slate-50 p-6 md:p-8 text-slate-900">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* NAGŁÓWEK MODUŁU */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
          <div>
            <div className="flex items-center gap-3">
              <span className="text-3xl">🌱</span>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  Moduł CO2 i Ślad Węglowy Odpadów Budowlanych
                </h1>
                <p className="text-sm text-slate-500 font-medium">
                  Ewidencja, transport i zagospodarowanie zwrotów oraz resztek budowlanych na magazyn
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3.5 py-1.5 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center gap-1.5 shadow-sm">
              <span>💶</span>
              <span>Wycena CO2 (ETS): <strong>{minEurPerTon} € – {maxEurPerTon} € / tonę</strong></span>
            </div>

            <button onClick={fetchData} disabled={loading} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50">
              <span className={loading ? "animate-spin" : ""}>🔄</span>
              Odśwież dane
            </button>
          </div>
        </div>

        {/* 4 KARTY KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI 1 */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Zwiezione Odpady & Resztki</span>
              <span className="p-2 bg-blue-50 text-blue-600 rounded-lg text-lg">🧱</span>
            </div>
            <div className="text-2xl font-black text-slate-900">
              {kpiData.totalWeightTonnes} <span className="text-sm font-semibold text-slate-500">t</span>
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1">
              Łącznie: <strong>{kpiData.totalWeightKg.toLocaleString()} kg</strong> resztek (w tym {kpiData.totalReuseKg.toLocaleString()} kg reuse / {kpiData.totalWasteKg.toLocaleString()} kg utylizacja)
            </div>
          </div>

          {/* KPI 2 */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Ślad Węglowy Transportu & Utylizacji</span>
              <span className="p-2 bg-rose-50 text-rose-600 rounded-lg text-lg">💨</span>
            </div>
            <div className="text-2xl font-black text-slate-900">
              {kpiData.totalCo2Kg.toLocaleString()} <span className="text-sm font-semibold text-slate-500">kg CO2e</span>
            </div>
            <div className="text-xs font-medium text-slate-500 mt-1">
              Odpowiada: <strong>{kpiData.totalCo2Tonnes} t CO2e</strong>
            </div>
          </div>

          {/* KPI 3 */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Wycena Emisji (Widełki ETS)</span>
              <span className="p-2 bg-amber-50 text-amber-700 rounded-lg text-lg">⚖️</span>
            </div>
            <div className="text-xl font-black text-slate-900">
              {kpiData.totalMinEur.toLocaleString()} € – {kpiData.totalMaxEur.toLocaleString()} €
            </div>
            <div className="text-xs font-bold text-emerald-700 mt-1">
              {kpiData.totalMinPln.toLocaleString()} PLN – {kpiData.totalMaxPln.toLocaleString()} PLN
            </div>
          </div>

          {/* KPI 4 */}
          <div className="bg-emerald-950 p-5 rounded-2xl border border-emerald-800 shadow-sm text-white relative overflow-hidden">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Odzysk & Cyrkularność (Reuse)</span>
              <span className="p-2 bg-emerald-900 text-emerald-300 rounded-lg text-lg">♻️</span>
            </div>
            <div className="text-2xl font-black text-emerald-400">
              {kpiData.totalSavedCo2Kg.toLocaleString()} <span className="text-sm font-semibold text-emerald-300">kg CO2</span>
            </div>
            <div className="text-xs font-medium text-emerald-300/80 mt-1">
              Zaoszczędzone dzięki ponownemu użyciu na magazynie
            </div>
          </div>
        </div>

        {/* ZAKŁADKI / TABS */}
        <div className="flex border-b border-slate-200 bg-white px-6 pt-3 rounded-t-2xl">
          <button onClick={function () { return setActiveTab("register"); }} className={"pb-3 px-4 text-sm font-bold border-b-2 transition flex items-center gap-2 ".concat(activeTab === "register"
            ? "border-blue-600 text-blue-600"
            : "border-transparent text-slate-500 hover:text-slate-800")}>
            <span>📋</span>
            Rejestr Protokołów z Odpadami ({filteredSummaries.length})
          </button>

          <button onClick={function () { return setActiveTab("simulator"); }} className={"pb-3 px-4 text-sm font-bold border-b-2 transition flex items-center gap-2 ".concat(activeTab === "simulator"
            ? "border-blue-600 text-blue-600"
            : "border-transparent text-slate-500 hover:text-slate-800")}>
            <span>🧮</span>
            Szybki Symulator / Kalkulator Odpadu
          </button>

          <button onClick={function () { return setActiveTab("settings"); }} className={"pb-3 px-4 text-sm font-bold border-b-2 transition flex items-center gap-2 ".concat(activeTab === "settings"
            ? "border-blue-600 text-blue-600"
            : "border-transparent text-slate-500 hover:text-slate-800")}>
            <span>📚</span>
            Baza Wskaźników & Ustawienia Widełek
          </button>
        </div>

        {/* TAB 1: REJESTR PROTOKOŁÓW */}
        {activeTab === "register" && (<div className="bg-white p-6 rounded-b-2xl border-x border-b border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="w-full sm:w-80 relative">
                <input type="text" placeholder="Szukaj po numerze, budowie lub materiale..." value={searchTerm} onChange={function (e) { return setSearchTerm(e.target.value); }} className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                <span className="absolute left-3 top-2.5 text-slate-400 text-sm">🔍</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-50 px-3 py-2 border border-slate-200 rounded-xl">
                  <span>Alokacja transportu:</span>
                  <select value={allocationMethod} onChange={function (e) { return setAllocationMethod(e.target.value); }} className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold focus:outline-none">
                    <option value="mass">Proporcjonalna do masy resztek (wg wzoru)</option>
                    <option value="dedicated_100">100% dedykowany kurs po zwrot</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer text-sm font-bold text-slate-700 bg-slate-50 px-4 py-2 border border-slate-200 rounded-xl">
                  <input type="checkbox" checked={filterWasteOnly} onChange={function (e) { return setFilterWasteOnly(e.target.checked); }} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"/>
                  <span>Tylko zwroty z resztkami / odpadami</span>
                </label>
              </div>
            </div>

            {loading ? (<div className="py-16 text-center text-slate-500 font-medium">
                <span className="inline-block animate-spin text-2xl mr-2">⏳</span>
                Pobieranie i przeliczanie śladu CO2 protokołów...
              </div>) : filteredSummaries.length === 0 ? (<div className="py-16 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <p className="text-base font-bold text-slate-700">Brak protokołów spełniających kryteria</p>
                <p className="text-xs text-slate-400 mt-1">Zmień frazę wyszukiwania lub odznacz filtr "Tylko zwroty z resztkami / odpadami".</p>
              </div>) : (<div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-black tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Nr Protokołu</th>
                      <th className="py-3 px-4">Budowa Źródłowa</th>
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4 text-center">Pozycje Resztek</th>
                      <th className="py-3 px-4 text-right">Masa Resztek (kg)</th>
                      <th className="py-3 px-4 text-right">Transp. CO2 (alokacja)</th>
                      <th className="py-3 px-4 text-right">Utyl. CO2</th>
                      <th className="py-3 px-4 text-right font-black text-slate-900">Łącznie CO2</th>
                      <th className="py-3 px-4 text-right">Wycena ({minEurPerTon}–{maxEurPerTon} €/t)</th>
                      <th className="py-3 px-4 text-center">Szczegóły</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {filteredSummaries.map(function (s) {
                    var isExpanded = expandedProtocolId === s.protocolId;
                    return (<react_1.default.Fragment key={s.protocolId}>
                          <tr className={"hover:bg-slate-50/80 transition ".concat(isExpanded ? "bg-blue-50/30" : "")}>
                            <td className="py-3 px-4 font-bold text-blue-600">
                              {s.protocolNumber}
                              {s.hasResiduals && (<span className="ml-2 px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded text-[9px] font-black uppercase border border-amber-300">
                                  Resztki
                                </span>)}
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-900">{s.siteName}</td>
                            <td className="py-3 px-4 text-slate-500">{s.date || "Brak daty"}</td>
                            <td className="py-3 px-4 text-center">
                              <span className="font-bold text-slate-900">{s.residualItemsCount}</span>
                              <span className="text-[10px] text-slate-400 block font-normal">(z {s.totalItemsCount} w prot.)</span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span className="font-bold text-slate-900">{s.totalEstimatedWeightKg.toLocaleString()} kg</span>
                              {s.totalCargoWeightKg > s.totalEstimatedWeightKg && (<span className="text-[10px] text-slate-400 block font-normal">
                                  z {s.totalCargoWeightKg.toLocaleString()} kg ładunku
                                </span>)}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-700">
                              <span className="font-bold text-slate-900">{s.transportCo2Kg.toFixed(2)} kg</span>
                              <span className="text-[10px] text-blue-600 block font-semibold">
                                alokacja {(s.allocationRatio * 100).toFixed(1)}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right text-slate-600">{s.disposalCo2Kg.toFixed(3)} kg</td>
                            <td className="py-3 px-4 text-right font-black text-rose-700">
                              {s.totalCo2EmissionKg.toFixed(2)} kg
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="font-bold text-slate-900">
                                {s.costs.minEur.toFixed(2)} € – {s.costs.maxEur.toFixed(2)} €
                              </div>
                              <div className="text-[10px] text-slate-500">
                                ({s.costs.minPln.toFixed(1)} – {s.costs.maxPln.toFixed(1)} PLN)
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button onClick={function () { return setExpandedProtocolId(isExpanded ? null : s.protocolId); }} className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition">
                                {isExpanded ? "Zwiń ▲" : "Pozycje ▼"}
                              </button>
                            </td>
                          </tr>

                          {/* ROZWINIĘCIE SZCZEGÓŁÓW POZYCJI PROTOKOŁU */}
                          {isExpanded && (<tr>
                              <td colSpan={10} className="p-4 bg-slate-100/60 border-y border-slate-200">
                                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
                                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <h4 className="font-black text-xs text-slate-800 uppercase tracking-wider">
                                      Zwiezione resztki materiałów: {s.protocolNumber} (Masa resztek: {s.totalEstimatedWeightKg} kg: {s.totalReuseWeightKg} kg ponowne użycie + {s.totalWasteWeightKg} kg ścinki/odpad do utylizacji | Alokacja transportu: {(s.allocationRatio * 100).toFixed(1)}% | Budowa: {s.siteName})
                                    </h4>
                                    <span className="text-xs font-bold text-emerald-700">
                                      Odzyskane CO2 (Reuse): +{s.totalCo2SavedKg} kg CO2
                                    </span>
                                  </div>

                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-100">
                                        <tr>
                                          <th className="py-2 px-3">Nazwa materiału / odpadu</th>
                                          <th className="py-2 px-3 text-center">Ilość w protokole</th>
                                          <th className="py-2 px-3 text-right">Szacowana waga</th>
                                          <th className="py-2 px-3">Metoda zagospodarowania</th>
                                          <th className="py-2 px-3 text-right">Emisja utylizacji</th>
                                          <th className="py-2 px-3 text-right">Status cyrkularności</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {s.itemDetails.map(function (it) { return (<tr key={it.itemId} className="hover:bg-slate-50">
                                            <td className="py-2.5 px-3">
                                              <div className="font-semibold text-slate-900">{it.itemName}</div>
                                              {it.notesAnalysis && (<div className="text-[10px] text-slate-500 font-medium">{it.notesAnalysis}</div>)}
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold text-slate-800">{it.quantity} {it.unit}</td>
                                            <td className="py-2.5 px-3 text-right">
                                              <span className="font-bold text-slate-900">{it.estimatedWeightKg} kg</span>
                                              <div className="text-[10px] text-slate-500">
                                                {it.reuseWeightKg > 0 && <span className="text-emerald-700 font-bold">{it.reuseWeightKg} kg reuse</span>}
                                                {it.reuseWeightKg > 0 && it.wasteWeightKg > 0 && <span> + </span>}
                                                {it.wasteWeightKg > 0 && <span className="text-orange-700 font-bold">{it.wasteWeightKg} kg odpad</span>}
                                              </div>
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-600">
                                              <div>{it.disposalMethodName}</div>
                                              <div className="text-[10px] text-slate-400">DEFRA 2025</div>
                                            </td>
                                            <td className="py-2.5 px-3 text-right text-rose-700 font-black">
                                              {it.disposalCo2Kg > 0 ? "".concat(it.disposalCo2Kg.toFixed(4), " kg CO2e") : "0.0000 kg"}
                                            </td>
                                            <td className="py-2.5 px-3 text-right">
                                              <div className="flex flex-col items-end gap-1">
                                                {it.reuseWeightKg > 0 && (<span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded font-bold text-[10px]">
                                                    ♻️ Reuse: {it.reuseWeightKg} kg
                                                  </span>)}
                                                {it.wasteWeightKg > 0 && (<span className="px-2 py-0.5 bg-orange-100 text-orange-900 border border-orange-300 rounded font-bold text-[10px]">
                                                    🗑️ Odpad/Ścinki: {it.wasteWeightKg} kg
                                                  </span>)}
                                              </div>
                                            </td>
                                          </tr>); })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>)}
                        </react_1.default.Fragment>);
                })}
                  </tbody>
                </table>
              </div>)}
          </div>)}

        {/* TAB 2: INTERAKTYWNY SYMULATOR / KALKULATOR */}
        {activeTab === "simulator" && (<div className="bg-white p-6 rounded-b-2xl border-x border-b border-slate-200/80 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-black text-slate-900">Szybki Symulator Śladu Węglowego CO2 Odpadów</h2>
              <p className="text-xs text-slate-500">
                Wprowadź parametry ładunku lub wybierz gotowy wzorzec, aby natychmiast poznać wygenerowaną emisję oraz koszt w widełkach ETS.
              </p>
            </div>

            {/* SZYBKIE WZORCE */}
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-2">
                Gotowe szablony ładunków z budowy:
              </span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={function () { return applyTemplate("Gruz betonowy (kruszywo)", 1000, "kg", "util_beton_skladowisko", 70); }} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 transition">
                  🧱 Gruz betonowy (1000 kg)
                </button>
                <button type="button" onClick={function () { return applyTemplate("Płyty G-K odpady / skrawki", 120, "kg", "util_budowlane_otwarta_petla", 50); }} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 transition">
                  📄 Płyty G-K skrawki (120 kg)
                </button>
                <button type="button" onClick={function () { return applyTemplate("Otwarte worki kleju / zaprawy", 4, "worki", "util_budowlane_otwarta_petla", 100); }} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 transition">
                  🥡 Resztki kleju (4 worki = 100 kg)
                </button>
                <button type="button" onClick={function () { return applyTemplate("Odpady drzewne / palety uszkodzone", 300, "kg", "util_drewno_skladowisko", 80); }} className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold rounded-lg border border-amber-300 transition">
                  🪵 Drewno szalunkowe (300 kg)
                </button>
                <button type="button" onClick={function () { return applyTemplate("Sprawne resztki na magazyn (farby, kleje)", 80, "kg", "reuse_magazyn", 60); }} className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold rounded-lg border border-emerald-300 transition">
                  ♻️ Sprawne resztki do magazynu (Reuse 80 kg)
                </button>
              </div>
            </div>

            {/* FORMULARZ SYMULATORA */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Nazwa materiału / odpadu</label>
                <input type="text" value={simName} onChange={function (e) { return setSimName(e.target.value); }} placeholder="np. Resztki zaprawy, gruz, płyty..." className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"/>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ilość i Jednostka</label>
                <div className="flex gap-2">
                  <input type="number" min={0.1} value={simQuantity} onChange={function (e) { return setSimQuantity(Number(e.target.value)); }} className="w-2/3 px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"/>
                  <select value={simUnit} onChange={function (e) { return setSimUnit(e.target.value); }} className="w-1/3 px-2 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    <option value="kg">kg</option>
                    <option value="tony">tony</option>
                    <option value="worki">worki</option>
                    <option value="wiadra">wiadra</option>
                    <option value="szt.">szt.</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dystans z budowy (km w 1 stronę)
                </label>
                <input type="number" min={1} value={simDistance} onChange={function (e) { return setSimDistance(Number(e.target.value)); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"/>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Kurs tam i z powrotem: {simDistance * 2} km</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Metoda zagospodarowania</label>
                <select value={simMethodKey} onChange={function (e) { return setSimMethodKey(e.target.value); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none">
                  {Object.entries(co2_calculator_1.DISPOSAL_CO2_FACTORS_KG_PER_TONNE).map(function (_a) {
                var key = _a[0], val = _a[1];
                return (<option key={key} value={key}>
                      {val.name} ({val.factor} kg/t)
                    </option>);
            })}
                </select>
              </div>
            </div>

            {/* KARTA WYNIKOWA SYMULACJI */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6 rounded-2xl shadow-lg border border-slate-700">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-700 pb-4 mb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Wyniki Szacunkowe dla Zwrotu</span>
                  <h3 className="text-xl font-black text-white">{simName} ({simQuantity} {simUnit})</h3>
                </div>

                <div className="text-right">
                  <div className="text-2xl font-black text-amber-400">
                    {simResults.costs.minEur} € – {simResults.costs.maxEur} €
                  </div>
                  <div className="text-xs font-bold text-emerald-400">
                    {simResults.costs.minPln} PLN – {simResults.costs.maxPln} PLN (ETS)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-center">
                <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Masa przeliczona</span>
                  <span className="text-2xl font-black text-white">{simResults.weightKg.toLocaleString()} kg</span>
                  <span className="text-[10px] text-slate-400 block mt-1">({(simResults.weightKg / 1000).toFixed(3)} t)</span>
                </div>

                <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Emisja transportu ({simDistance * 2} km)</span>
                  <span className="text-2xl font-black text-rose-400">{simResults.transportCo2.toFixed(2)} kg CO2</span>
                  <span className="text-[10px] text-slate-400 block mt-1">ON: {fuelConsumption} l/100km</span>
                </div>

                <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Emisja utylizacji / procesu</span>
                  <span className="text-2xl font-black text-orange-400">{simResults.disposalCo2.toFixed(3)} kg CO2e</span>
                  <span className="text-[10px] text-slate-400 block mt-1">DEFRA 2025</span>
                </div>

                <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Łączny ślad węglowy</span>
                  <span className="text-2xl font-black text-blue-400">{simResults.totalCo2.toFixed(2)} kg CO2e</span>
                  <span className="text-[10px] text-slate-400 block mt-1">Suma transport + zagospodarowanie</span>
                </div>
              </div>

              {simResults.isReuse && (<div className="mt-4 p-3 bg-emerald-900/50 border border-emerald-600 rounded-xl text-xs text-emerald-200 font-semibold flex items-center justify-between">
                  <span>♻️ Cyrkularność magazynowa: Przyjęcie resztki do powtórnego użycia zapobiega produkcji nowego materiału!</span>
                  <span className="font-black text-sm text-emerald-300">Zaoszczędzono: ~{simResults.savedCo2} kg CO2</span>
                </div>)}
            </div>
          </div>)}

        {/* TAB 3: BAZA WSKAŹNIKÓW I PARAMETRY */}
        {activeTab === "settings" && (<div className="bg-white p-6 rounded-b-2xl border-x border-b border-slate-200/80 shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-black text-slate-900">Baza Wskaźników Emisyjności CO2 i Konfiguracja Kosztów</h2>
              <p className="text-xs text-slate-500">
                Wskaźniki oparte na danych KOBiZE 2026 oraz UK DEFRA 2025 (dokument 'baza_wskaznikow_co2.md').
              </p>
            </div>

            {/* TABELA WSKAŹNIKÓW UTYLIZACJI */}
            <div>
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-2">
                1. Wskaźniki utylizacji odpadów budowlanych (DEFRA 2025)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Klucz metody</th>
                      <th className="py-2.5 px-4">Nazwa wskaźnika / procesu</th>
                      <th className="py-2.5 px-4 text-right">Wartość wskaźnika</th>
                      <th className="py-2.5 px-4 text-center">Status źródła</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(co2_calculator_1.DISPOSAL_CO2_FACTORS_KG_PER_TONNE).map(function (_a) {
                var key = _a[0], val = _a[1];
                return (<tr key={key} className="hover:bg-slate-50">
                        <td className="py-2 px-4 font-mono text-[11px] text-slate-500">{key}</td>
                        <td className="py-2 px-4 font-semibold text-slate-800">{val.name}</td>
                        <td className="py-2 px-4 text-right font-black text-slate-900">{val.factor} kg CO2e / tonę</td>
                        <td className="py-2 px-4 text-center">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-bold">
                            {val.status}
                          </span>
                        </td>
                      </tr>);
            })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* PALIWA I TRANSPORT */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">
                  2. Emisja transportu floty (KOBiZE 2026, tabela 16)
                </h3>
                <ul className="space-y-2 text-xs text-slate-700 font-medium">
                  <li className="flex justify-between border-b border-slate-200 pb-1.5">
                    <span>Paliwo pojazdów:</span>
                    <strong className="text-slate-900">Olej napędowy (ON)</strong>
                  </li>
                  <li className="flex justify-between border-b border-slate-200 pb-1.5">
                    <span>Wartość opałowa (WO):</span>
                    <strong className="text-slate-900">43.0 MJ/kg</strong>
                  </li>
                  <li className="flex justify-between border-b border-slate-200 pb-1.5">
                    <span>Wskaźnik emisji (WE):</span>
                    <strong className="text-slate-900">74.1 kg CO2/GJ</strong>
                  </li>
                  <li className="flex justify-between border-b border-slate-200 pb-1.5">
                    <span>Przyjęta gęstość ON:</span>
                    <strong className="text-slate-900">0.835 kg/l</strong>
                  </li>
                  <li className="flex justify-between pt-1 text-blue-900 font-black">
                    <span>Wskaźnik końcowy na 1 litr paliwa:</span>
                    <span>{co2_calculator_1.CO2_GLOBAL_PARAMS.dieselCo2PerLiterKg} kg CO2 / litr</span>
                  </li>
                </ul>
              </div>

              {/* EDYCJA WIDEŁEK KOSZTOWYCH */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  3. Konfiguracja Widełek Finansowych & Floty
                </h3>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Cena MIN (€ / tonę CO2)</label>
                    <input type="number" value={minEurPerTon} onChange={function (e) { return setMinEurPerTon(Number(e.target.value)); }} className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold"/>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Cena MAX (€ / tonę CO2)</label>
                    <input type="number" value={maxEurPerTon} onChange={function (e) { return setMaxEurPerTon(Number(e.target.value)); }} className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold"/>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kurs EUR/PLN</label>
                    <input type="number" step={0.01} value={eurToPlnRate} onChange={function (e) { return setEurToPlnRate(Number(e.target.value)); }} className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold"/>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Średnie spalanie pojazdu (l/100km)</label>
                    <input type="number" step={0.1} value={fuelConsumption} onChange={function (e) { return setFuelConsumption(Number(e.target.value)); }} className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold"/>
                  </div>
                </div>

                <div className="pt-2">
                  <button onClick={function () { return alert("Parametry zaktualizowane pomyślnie w bieżącej sesji!"); }} className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition">
                    Zastosuj parametry
                  </button>
                </div>
              </div>
            </div>
          </div>)}

      </div>
    </div>);
}
