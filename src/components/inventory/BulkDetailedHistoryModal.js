"use client";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = BulkDetailedHistoryModal;
var react_1 = require("react");
function BulkDetailedHistoryModal(_a) {
    var isOpen = _a.isOpen, onClose = _a.onClose, item = _a.item, protocols = _a.protocols, loading = _a.loading, sitesDictionary = _a.sitesDictionary, onRefresh = _a.onRefresh;
    var _b = (0, react_1.useState)("ALL"), filterType = _b[0], setFilterType = _b[1];
    var _c = (0, react_1.useState)(""), searchQuery = _c[0], setSearchQuery = _c[1];
    var _d = (0, react_1.useState)(null), selectedSiteFilter = _d[0], setSelectedSiteFilter = _d[1];
    // Obliczenia stanów magazyn + budowy
    var unit = (item === null || item === void 0 ? void 0 : item.unit) || "szt.";
    var availableQty = Number(item === null || item === void 0 ? void 0 : item.availableQuantity) || 0;
    // Alokacje na budowach
    var siteAllocations = (0, react_1.useMemo)(function () {
        if (!(item === null || item === void 0 ? void 0 : item.allocations))
            return [];
        return Object.entries(item.allocations)
            .map(function (_a) {
            var siteId = _a[0], qty = _a[1];
            var siteName = sitesDictionary[siteId] || siteId;
            return {
                siteId: siteId,
                siteName: siteName,
                quantity: Number(qty) || 0
            };
        })
            .filter(function (alloc) { return alloc.quantity > 0; })
            .sort(function (a, b) { return b.quantity - a.quantity; });
    }, [item === null || item === void 0 ? void 0 : item.allocations, sitesDictionary]);
    var totalOnSites = (0, react_1.useMemo)(function () {
        return siteAllocations.reduce(function (sum, s) { return sum + s.quantity; }, 0);
    }, [siteAllocations]);
    var estimatedTotal = availableQty + totalOnSites;
    // Statystyki z protokołów
    var protocolStats = (0, react_1.useMemo)(function () {
        var totalIssued = 0;
        var totalReturned = 0;
        var issueCount = 0;
        var returnCount = 0;
        protocols.forEach(function (p) {
            var _a, _b, _c, _d;
            var isIssue = ((_a = p.type) === null || _a === void 0 ? void 0 : _a.toUpperCase().includes("WYDANIE")) || ((_b = p.type) === null || _b === void 0 ? void 0 : _b.toUpperCase()) === "WYD";
            var isReturn = ((_c = p.type) === null || _c === void 0 ? void 0 : _c.toUpperCase().includes("ZWROT")) || ((_d = p.type) === null || _d === void 0 ? void 0 : _d.toUpperCase()) === "ZWR";
            var qty = Number(p.quantity) || 0;
            if (isIssue) {
                totalIssued += qty;
                issueCount++;
            }
            else if (isReturn) {
                totalReturned += qty;
                returnCount++;
            }
        });
        return {
            totalIssued: totalIssued,
            totalReturned: totalReturned,
            issueCount: issueCount,
            returnCount: returnCount,
            netBalance: totalIssued - totalReturned
        };
    }, [protocols]);
    // Filtrowanie listy protokołów
    var filteredProtocols = (0, react_1.useMemo)(function () {
        return protocols.filter(function (p) {
            var _a, _b, _c, _d;
            var isIssue = ((_a = p.type) === null || _a === void 0 ? void 0 : _a.toUpperCase().includes("WYDANIE")) || ((_b = p.type) === null || _b === void 0 ? void 0 : _b.toUpperCase()) === "WYD";
            var isReturn = ((_c = p.type) === null || _c === void 0 ? void 0 : _c.toUpperCase().includes("ZWROT")) || ((_d = p.type) === null || _d === void 0 ? void 0 : _d.toUpperCase()) === "ZWR";
            if (filterType === "WYDANIE" && !isIssue)
                return false;
            if (filterType === "ZWROT" && !isReturn)
                return false;
            if (selectedSiteFilter) {
                var matchesSite = (p.siteId === selectedSiteFilter) ||
                    (p.siteName && p.siteName.toLowerCase() === selectedSiteFilter.toLowerCase());
                if (!matchesSite)
                    return false;
            }
            if (searchQuery.trim()) {
                var q = searchQuery.toLowerCase().trim();
                var matchProtoId = (p.protocolId || "").toLowerCase().includes(q);
                var matchSite = (p.siteName || "").toLowerCase().includes(q);
                var matchUser = (p.user || "").toLowerCase().includes(q);
                var matchNotes = (p.notes || "").toLowerCase().includes(q);
                var matchDate = (p.documentDate || "").includes(q);
                return matchProtoId || matchSite || matchUser || matchNotes || matchDate;
            }
            return true;
        });
    }, [protocols, filterType, selectedSiteFilter, searchQuery]);
    if (!isOpen || !item)
        return null;
    return (<div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-fade-in" onClick={onClose}>
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200" onClick={function (e) { return e.stopPropagation(); }}>
                {/* NAGŁÓWEK */}
                <div className="bg-slate-900 text-white p-5 sm:p-6 flex justify-between items-start border-b border-slate-800">
                    <div className="flex items-start gap-4 min-w-0">
                        {item.imageUrl ? (<img src={item.imageUrl} alt={item.name} className="w-14 h-14 object-cover rounded-2xl border-2 border-slate-700 flex-shrink-0 bg-slate-800"/>) : (<div className="w-14 h-14 rounded-2xl bg-slate-800 border-2 border-slate-700 flex items-center justify-center text-2xl flex-shrink-0">
                                📦
                            </div>)}
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                                <span className="bg-blue-600/30 text-blue-300 border border-blue-500/40 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                    Sprzęt Bulk / Systemowy
                                </span>
                                <span className="font-mono text-xs font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-lg border border-amber-400/20">
                                    Kod: {item.inventoryNumber || "BRAK"}
                                </span>
                                {item.category && (<span className="text-[11px] text-slate-400">
                                        {item.category} {item.subcategory ? "\u203A ".concat(item.subcategory) : ""}
                                    </span>)}
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-white truncate tracking-tight">
                                {item.name}
                            </h2>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {onRefresh && (<button onClick={onRefresh} title="Odśwież dane" className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center justify-center transition">
                                🔄
                            </button>)}
                        <button onClick={onClose} className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center text-2xl font-light leading-none transition">
                            &times;
                        </button>
                    </div>
                </div>

                {/* ZAWARTOŚĆ PRZEWIJANA */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/50">
                    
                    {/* 1. KARTY KPI: SZACUNKOWA ŁĄCZNA ILOŚĆ (MAGAZYN + BUDOWY) */}
                    <div>
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-xs font-black uppercase text-slate-500 tracking-wider flex items-center gap-2">
                                <span>📊</span> Bilans Stanu Magazynowego i Budów
                            </h3>
                            <span className="text-[11px] font-bold text-slate-400">
                                Jednostka: <b className="text-slate-700">{unit}</b>
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            {/* Karta 1: Magazyn */}
                            <div className="bg-white border-2 border-blue-100 rounded-2xl p-4 shadow-sm hover:border-blue-300 transition">
                                <div className="flex items-center justify-between text-blue-600 mb-1">
                                    <span className="text-xs font-black uppercase tracking-wider">🏬 Stan na Magazynie</span>
                                    <span className="text-lg">📦</span>
                                </div>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                    <span className="text-3xl font-black text-slate-800">{availableQty}</span>
                                    <span className="text-xs font-bold text-slate-400">{unit}</span>
                                </div>
                                <p className="text-[11px] text-blue-700 font-medium mt-1">
                                    Sprzęt fizycznie dostępny do wydania
                                </p>
                            </div>

                            {/* Karta 2: Budowy */}
                            <div className="bg-white border-2 border-amber-100 rounded-2xl p-4 shadow-sm hover:border-amber-300 transition">
                                <div className="flex items-center justify-between text-amber-600 mb-1">
                                    <span className="text-xs font-black uppercase tracking-wider">🏗️ Łącznie na Budowach</span>
                                    <span className="text-lg">🚧</span>
                                </div>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                    <span className="text-3xl font-black text-slate-800">{totalOnSites}</span>
                                    <span className="text-xs font-bold text-slate-400">{unit}</span>
                                </div>
                                <p className="text-[11px] text-amber-700 font-medium mt-1">
                                    Na {siteAllocations.length} {siteAllocations.length === 1 ? "aktywnej budowie" : "aktywnych budowach"}
                                </p>
                            </div>

                            {/* Karta 3: Łączna Szacowana Ilość (Magazyn + Budowy) */}
                            <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl p-4 shadow-md">
                                <div className="flex items-center justify-between text-emerald-100 mb-1">
                                    <span className="text-xs font-black uppercase tracking-wider">📦 Szacowana Łączna Ilość</span>
                                    <span className="text-lg">⚖️</span>
                                </div>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                    <span className="text-3xl font-black text-white">{estimatedTotal}</span>
                                    <span className="text-xs font-bold text-emerald-100">{unit}</span>
                                </div>
                                <p className="text-[11px] text-emerald-100 font-medium mt-1">
                                    Magazyn ({availableQty}) + Budowy ({totalOnSites})
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* 2. AKTUALNY ROZKŁAD NA BUDOWACH (GDZIE JEST SPRZĘT?) */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                            <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                                <span>📍</span> Aktualna obecność na budowach (Alokacje)
                            </h4>
                            {selectedSiteFilter && (<button onClick={function () { return setSelectedSiteFilter(null); }} className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 self-start">
                                    <span>✕ Wyzeruj filtr budowy ({sitesDictionary[selectedSiteFilter] || selectedSiteFilter})</span>
                                </button>)}
                        </div>

                        {siteAllocations.length === 0 ? (<div className="text-center py-5 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                <p className="text-slate-500 text-xs font-bold">
                                    Wszystkie sztuki znajdują się obecnie na magazynie.
                                </p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Brak aktywnych stanów zaalokowanych na budowach.
                                </p>
                            </div>) : (<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {siteAllocations.map(function (alloc) {
                var isSelected = selectedSiteFilter === alloc.siteId || selectedSiteFilter === alloc.siteName;
                var percent = estimatedTotal > 0 ? Math.round((alloc.quantity / estimatedTotal) * 100) : 0;
                return (<div key={alloc.siteId} onClick={function () { return setSelectedSiteFilter(isSelected ? null : alloc.siteId); }} className={"p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ".concat(isSelected
                        ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-300'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200')} title="Kliknij, aby przefiltrować protokoły poniżej do tej budowy">
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 truncate">
                                                    🏗️ {alloc.siteName}
                                                </p>
                                                <p className="text-[10px] text-slate-400">
                                                    {percent}% całości sprzętu
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <span className="text-sm font-black text-amber-700 bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-200">
                                                    {alloc.quantity} {unit}
                                                </span>
                                            </div>
                                        </div>);
            })}
                            </div>)}
                    </div>

                    {/* 3. HISTORIA PROTOKOŁÓW (WYDANIA, ZWROTY) */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b pb-4">
                            <div>
                                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-2">
                                    <span>📜</span> Rejestr Protokołów danego przedmiotu
                                </h4>
                                <div className="flex items-center gap-3 text-[11px] font-bold text-slate-500 mt-1 flex-wrap">
                                    <span>
                                        ↗️ Łącznie wydano: <strong className="text-blue-700">{protocolStats.totalIssued} {unit}</strong> ({protocolStats.issueCount} prot.)
                                    </span>
                                    <span className="text-slate-300">•</span>
                                    <span>
                                        ↙️ Łącznie zwrócono: <strong className="text-emerald-700">{protocolStats.totalReturned} {unit}</strong> ({protocolStats.returnCount} prot.)
                                    </span>
                                </div>
                            </div>

                            {/* FILTRY I WYSZUKIWARKA */}
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-bold">
                                    <button onClick={function () { return setFilterType("ALL"); }} className={"px-3 py-1.5 rounded-lg transition ".concat(filterType === "ALL"
            ? "bg-white text-slate-800 shadow-sm"
            : "text-slate-500 hover:text-slate-800")}>
                                        Wszystkie ({protocols.length})
                                    </button>
                                    <button onClick={function () { return setFilterType("WYDANIE"); }} className={"px-3 py-1.5 rounded-lg transition flex items-center gap-1 ".concat(filterType === "WYDANIE"
            ? "bg-blue-600 text-white shadow-sm"
            : "text-slate-500 hover:text-blue-600")}>
                                        <span>↗️</span> Wydania ({protocolStats.issueCount})
                                    </button>
                                    <button onClick={function () { return setFilterType("ZWROT"); }} className={"px-3 py-1.5 rounded-lg transition flex items-center gap-1 ".concat(filterType === "ZWROT"
            ? "bg-emerald-600 text-white shadow-sm"
            : "text-slate-500 hover:text-emerald-600")}>
                                        <span>↙️</span> Zwroty ({protocolStats.returnCount})
                                    </button>
                                </div>

                                <input type="text" placeholder="🔍 Szukaj protokołu, budowy..." value={searchQuery} onChange={function (e) { return setSearchQuery(e.target.value); }} className="text-xs px-3 py-2 border rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-blue-400 w-48 sm:w-56"/>
                            </div>
                        </div>

                        {/* LISTA / TABELA PROTOKOŁÓW */}
                        {loading ? (<div className="py-12 text-center text-slate-400 animate-pulse space-y-2">
                                <span className="text-3xl block">⏳</span>
                                <p className="text-xs font-bold">Przeszukiwanie bazy protokołów dla tego przedmiotu...</p>
                            </div>) : filteredProtocols.length === 0 ? (<div className="py-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                                <span className="text-3xl block mb-2">📋</span>
                                <p className="text-slate-500 text-sm font-bold">
                                    Brak protokołów spełniających wybrane kryteria.
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    {protocols.length === 0
                ? "Dla tego przedmiotu nie zarejestrowano jeszcze protokołów wydania ani zwrotu."
                : "Zmień parametry wyszukiwania lub zresetuj filtr."}
                                </p>
                            </div>) : (<div className="overflow-x-auto border border-slate-200 rounded-xl">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-100/80 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                                        <tr>
                                            <th className="p-3">Data</th>
                                            <th className="p-3">Nr Protokołu</th>
                                            <th className="p-3">Typ</th>
                                            <th className="p-3">Budowa</th>
                                            <th className="p-3 text-right">Ilość</th>
                                            <th className="p-3">Osoba</th>
                                            <th className="p-3">Uwagi / Notatka</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredProtocols.map(function (p, idx) {
                var _a, _b, _c, _d;
                var isIssue = ((_a = p.type) === null || _a === void 0 ? void 0 : _a.toUpperCase().includes("WYDANIE")) || ((_b = p.type) === null || _b === void 0 ? void 0 : _b.toUpperCase()) === "WYD";
                var isReturn = ((_c = p.type) === null || _c === void 0 ? void 0 : _c.toUpperCase().includes("ZWROT")) || ((_d = p.type) === null || _d === void 0 ? void 0 : _d.toUpperCase()) === "ZWR";
                var formattedDate = p.documentDate
                    ? new Date(p.documentDate).toLocaleDateString("pl-PL")
                    : (p.createdAt ? new Date(p.createdAt).toLocaleDateString("pl-PL") : "---");
                return (<tr key={p.id || idx} className="hover:bg-slate-50/80 transition">
                                                    <td className="p-3 font-mono text-slate-600 whitespace-nowrap">
                                                        📅 {formattedDate}
                                                    </td>
                                                    <td className="p-3 whitespace-nowrap">
                                                        <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                                            {p.protocolId}
                                                        </span>
                                                        {p.documentSource && (<span className="ml-1.5 text-[9px] text-slate-400 uppercase">
                                                                ({p.documentSource === "PAPER" ? "papier" : "app"})
                                                            </span>)}
                                                    </td>
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isIssue ? (<span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-800 rounded-lg font-black text-[10px] uppercase">
                                                                <span>↗️</span> Wydanie
                                                            </span>) : isReturn ? (<span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-lg font-black text-[10px] uppercase">
                                                                <span>↙️</span> Zwrot
                                                            </span>) : (<span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-black text-[10px] uppercase">
                                                                {p.type}
                                                            </span>)}
                                                    </td>
                                                    <td className="p-3 font-bold text-slate-700">
                                                        🏗️ {p.siteName}
                                                    </td>
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {isIssue ? (<span className="font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                                                -{p.quantity} {p.unit || unit}
                                                            </span>) : (<span className="font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                                                +{p.quantity} {p.unit || unit}
                                                            </span>)}
                                                    </td>
                                                    <td className="p-3 text-slate-500 whitespace-nowrap">
                                                        👤 {p.user}
                                                    </td>
                                                    <td className="p-3 text-slate-500 max-w-xs truncate">
                                                        {p.notes || <span className="text-slate-300 italic">Brak uwag</span>}
                                                    </td>
                                                </tr>);
            })}
                                    </tbody>
                                </table>
                            </div>)}
                    </div>
                </div>

                {/* STOPKA MODALA */}
                <div className="p-4 bg-slate-100 border-t border-slate-200 flex justify-between items-center">
                    <p className="text-xs text-slate-500">
                        Podsumowanie: <b>{filteredProtocols.length}</b> pozycji w historii
                    </p>
                    <button onClick={onClose} className="px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow transition">
                        Zamknij
                    </button>
                </div>
            </div>
        </div>);
}
