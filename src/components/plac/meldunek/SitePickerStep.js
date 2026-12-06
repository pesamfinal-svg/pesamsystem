'use client';
"use strict";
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
exports.SitePickerStep = SitePickerStep;
var react_1 = require("react");
var WizardShell_1 = require("./WizardShell");
function SitePickerStep(_a) {
    var sites = _a.sites, recentNotes = _a.recentNotes, selectedSiteId = _a.selectedSiteId, siteSearch = _a.siteSearch, onSiteSearchChange = _a.onSiteSearchChange, onSelectSite = _a.onSelectSite, onNext = _a.onNext, _b = _a.accent, accent = _b === void 0 ? 'emerald' : _b;
    var _c = (0, react_1.useState)(false), showAllAZ = _c[0], setShowAllAZ = _c[1];
    // Wyznaczamy "Ostatnio używane" na podstawie recentNotes lub pierwszych 4 budów
    var recentSites = (0, react_1.useMemo)(function () {
        var _a;
        var picked = [];
        var seen = new Set();
        var _loop_1 = function (note) {
            var hint = (_a = note.site_hint) === null || _a === void 0 ? void 0 : _a.trim().toLowerCase();
            if (!hint)
                return "continue";
            var found = sites.find(function (s) { return s.name.toLowerCase() === hint || s.name.toLowerCase().includes(hint); });
            if (found && !seen.has(found.id)) {
                seen.add(found.id);
                picked.push(found);
            }
            if (picked.length >= 6)
                return "break";
        };
        for (var _i = 0, recentNotes_1 = recentNotes; _i < recentNotes_1.length; _i++) {
            var note = recentNotes_1[_i];
            var state_1 = _loop_1(note);
            if (state_1 === "break")
                break;
        }
        if (picked.length < 4) {
            for (var _b = 0, sites_1 = sites; _b < sites_1.length; _b++) {
                var s = sites_1[_b];
                if (!seen.has(s.id)) {
                    seen.add(s.id);
                    picked.push(s);
                }
                if (picked.length >= 4)
                    break;
            }
        }
        return picked;
    }, [sites, recentNotes]);
    var filteredAZ = (0, react_1.useMemo)(function () {
        var q = siteSearch.trim().toLowerCase();
        var list = q
            ? sites.filter(function (s) {
                return s.name.toLowerCase().includes(q) ||
                    (s.location && s.location.toLowerCase().includes(q));
            })
            : sites;
        return __spreadArray([], list, true).sort(function (a, b) { return a.name.localeCompare(b.name, 'pl'); });
    }, [sites, siteSearch]);
    var isSearching = siteSearch.trim().length > 0;
    var displayList = isSearching || showAllAZ ? filteredAZ : recentSites;
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Na jaką budowę?</h1>
          <p className="text-base text-[#9fb3d1]">Dotknij kafelka lub wyszukaj budowę</p>
        </div>

        <input type="text" value={siteSearch} onChange={function (e) { return onSiteSearchChange(e.target.value); }} placeholder="Szukaj budowy..." aria-label="Szukaj budowy" className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white placeholder:text-[#9fb3d1]/60"/>

        {!isSearching && !showAllAZ && (<div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Ostatnio używane
          </div>)}
        {(isSearching || showAllAZ) && (<div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            {isSearching ? "Wyniki (".concat(filteredAZ.length, ")") : "Wszystkie budowy (A\u2013Z, ".concat(filteredAZ.length, ")")}
          </div>)}

        <div className="grid grid-cols-2 gap-2.5">
          {displayList.map(function (s) {
            var active = selectedSiteId === s.id;
            return (<button key={s.id} type="button" onClick={function () { return onSelectSite(s); }} className={"min-h-[68px] rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.98] flex flex-col justify-center ".concat(active
                    ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                    : 'border-[#33415c] bg-[#111b2e] text-slate-100 hover:border-slate-500')}>
                <span className="text-sm font-black leading-snug line-clamp-2">{s.name}</span>
                {s.location && (<span className="text-[11px] font-medium text-[#9fb3d1] mt-0.5 line-clamp-1">
                    {s.location}
                  </span>)}
              </button>);
        })}
        </div>

        {displayList.length === 0 && (<p className="text-sm text-[#9fb3d1] text-center py-4">
            Brak pasujących budów w liście / cache offline.
          </p>)}

        {!isSearching && sites.length > recentSites.length && (<button type="button" onClick={function () { return setShowAllAZ(function (v) { return !v; }); }} className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:bg-slate-800 px-4 py-3 text-sm font-black text-slate-200 active:scale-[0.98] transition">
            {showAllAZ ? 'Pokaż tylko ostatnio używane' : "Wszystkie budowy (A\u2013Z \u00B7 ".concat(sites.length, ")")}
          </button>)}
      </div>

      <WizardShell_1.BottomCta label="Dalej" disabled={!selectedSiteId} onClick={onNext} variant={accent}/>
    </main>);
}
