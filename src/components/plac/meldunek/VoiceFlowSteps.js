'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VoiceSpeakStep = VoiceSpeakStep;
exports.VoiceQuestionStep = VoiceQuestionStep;
exports.VoiceSummaryStep = VoiceSummaryStep;
var react_1 = require("react");
var WizardShell_1 = require("./WizardShell");
function VoiceSpeakStep(_a) {
    var recordingContext = _a.recordingContext, recordingSec = _a.recordingSec, isParsingAi = _a.isParsingAi, isOnline = _a.isOnline, hasAudioBlob = _a.hasAudioBlob, onStartRecord = _a.onStartRecord, onStopRecord = _a.onStopRecord, onSaveOffline = _a.onSaveOffline, onFillManually = _a.onFillManually;
    var isRecording = recordingContext === 'START';
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col justify-between p-4 space-y-4">
      <div className="space-y-3">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">
            Powiedz jednym zdaniem
          </h1>
          <p className="text-base text-[#9fb3d1]">AI rozpozna budowę, sklep, dokument i towar</p>
        </div>

        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-4 space-y-2 text-sm">
          <div className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Przykład wypowiedzi
          </div>
          <p className="text-slate-100 font-bold leading-snug">
            „Brico, budowa Tuchów, WZ 44, zawiasy i wkręty”
          </p>
          <p className="text-xs text-[#9fb3d1] leading-snug">
            Na KSeF: „Ryglice z Maluxa, faktura na KSeF, 4 farby”
          </p>
        </div>
      </div>

      <div className="my-auto py-2">
        {isParsingAi ? (<div className="w-full min-h-[200px] rounded-3xl border border-[#34d399]/50 bg-[#111b2e] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="text-4xl animate-pulse">✨</span>
            <p className="text-lg font-black text-[#34d399]">AI sprawdza…</p>
          </div>) : isRecording ? (<button type="button" onClick={onStopRecord} className="w-full min-h-[200px] rounded-3xl border-2 border-rose-400 bg-[#dc2626] hover:bg-rose-600 active:scale-[0.98] transition shadow-2xl flex flex-col items-center justify-center gap-2 p-6 animate-pulse">
            <span className="text-5xl">⏹️</span>
            <span className="text-2xl font-black text-white">Zakończ ({recordingSec}s)</span>
            <span className="text-xs font-bold text-rose-100">Kliknij, gdy skończysz mówić</span>
          </button>) : (<button type="button" onClick={onStartRecord} className="w-full min-h-[200px] rounded-3xl border-2 border-rose-500/80 bg-[#dc2626] hover:bg-rose-600 active:scale-[0.98] transition shadow-2xl flex flex-col items-center justify-center gap-2 p-6">
            <span className="text-5xl">🎙️</span>
            <span className="text-2xl font-black text-white">Nagraj meldunek</span>
            <span className="text-xs font-bold text-rose-100">Naciśnij i mów</span>
          </button>)}
      </div>

      <div className="space-y-2.5 pb-[max(8px,env(safe-area-inset-bottom))]">
        {!isOnline && hasAudioBlob && (<button type="button" onClick={onSaveOffline} className="w-full min-h-[56px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black shadow-lg active:scale-[0.98]">
            Zapisz nagranie w kolejce offline
          </button>)}
        <button type="button" disabled={isParsingAi || isRecording} onClick={onFillManually} className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:bg-slate-800 active:scale-[0.98] transition px-4 py-3 text-sm font-black text-slate-200 disabled:opacity-50">
          Wypełnij ręcznie
        </button>
      </div>
    </main>);
}
function VoiceQuestionStep(_a) {
    var missingKind = _a.missingKind, recognizedSite = _a.recognizedSite, recognizedVendor = _a.recognizedVendor, recognizedMode = _a.recognizedMode, recognizedItems = _a.recognizedItems, sites = _a.sites, siteCandidates = _a.siteCandidates, siteSearch = _a.siteSearch, onSiteSearchChange = _a.onSiteSearchChange, onSelectSite = _a.onSelectSite, vendorTiles = _a.vendorTiles, vendorHint = _a.vendorHint, customVendorMode = _a.customVendorMode, onSelectVendorTile = _a.onSelectVendorTile, onEnableCustomVendor = _a.onEnableCustomVendor, onChangeVendorHint = _a.onChangeVendorHint, onConfirmCustomVendor = _a.onConfirmCustomVendor, onSelectMode = _a.onSelectMode, wzRef = _a.wzRef, onChangeWzRef = _a.onChangeWzRef, recordingContext = _a.recordingContext, recordingSec = _a.recordingSec, onToggleRecordWzRef = _a.onToggleRecordWzRef, onFinishWzRef = _a.onFinishWzRef;
    var _b = (0, react_1.useState)(siteCandidates.length <= 1), showOtherSiteSearch = _b[0], setShowOtherSiteSearch = _b[1];
    var filteredSites = (0, react_1.useMemo)(function () {
        var q = siteSearch.trim().toLowerCase();
        var list = q
            ? sites.filter(function (s) {
                return s.name.toLowerCase().includes(q) ||
                    (s.location && s.location.toLowerCase().includes(q));
            })
            : sites;
        return list;
    }, [sites, siteSearch]);
    var title = missingKind === 'site'
        ? siteCandidates.length > 1
            ? 'Która budowa?'
            : 'Wybierz budowę'
        : missingKind === 'vendor'
            ? 'Gdzie kupiłeś?'
            : missingKind === 'mode'
                ? 'Jaki dokument?'
                : 'Numer WZ?';
    var subtitle = missingKind === 'site'
        ? siteCandidates.length > 1
            ? 'AI znalazło kilka pasujących budów'
            : 'Nie rozpoznano budowy z nagrania'
        : missingKind === 'vendor'
            ? 'Dotknij hurtowni lub wpisz nazwę'
            : missingKind === 'mode'
                ? 'Wybierz WZ lub Fakturę KSeF'
                : 'Podaj lub podyktuj numer WZ (możesz też pominąć)';
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        {/* Zielone plakietki tego, co AI już zrozumiało */}
        {(recognizedSite || recognizedVendor || recognizedMode || recognizedItems) && (<div className="flex flex-wrap gap-1.5">
            {recognizedSite && (<span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedSite}
              </span>)}
            {recognizedVendor && (<span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedVendor}
              </span>)}
            {recognizedMode && (<span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399]">
                ✓ {recognizedMode}
              </span>)}
            {recognizedItems && (<span className="rounded-full border border-[#34d399]/50 bg-[#34d399]/15 px-3 py-1 text-xs font-black text-[#34d399] max-w-full truncate">
                ✓ {recognizedItems}
              </span>)}
          </div>)}

        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">{title}</h1>
          <p className="text-base text-[#9fb3d1]">{subtitle}</p>
        </div>

        {/* Pytanie 1: Budowa */}
        {missingKind === 'site' && (<div className="space-y-3">
            {siteCandidates.length > 1 && (<div className="space-y-2.5">
                {siteCandidates.map(function (cand) { return (<button key={cand.id} type="button" onClick={function () { return onSelectSite(cand); }} className="w-full min-h-[60px] rounded-2xl border-2 border-[#fbbf24] bg-[#fbbf24]/15 hover:bg-[#fbbf24]/25 px-4 py-3.5 text-left text-base font-black text-[#fbbf24] active:scale-[0.98] transition">
                    {cand.name}
                  </button>); })}
                {!showOtherSiteSearch && (<button type="button" onClick={function () { return setShowOtherSiteSearch(true); }} className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-sm font-black text-slate-200">
                    Inna budowa (szukaj)
                  </button>)}
              </div>)}

            {showOtherSiteSearch && (<div className="space-y-2.5">
                <input type="text" value={siteSearch} onChange={function (e) { return onSiteSearchChange(e.target.value); }} placeholder="Szukaj budowy..." className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white"/>
                <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
                  {filteredSites.map(function (s) { return (<button key={s.id} type="button" onClick={function () { return onSelectSite(s); }} className="min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:border-[#34d399] p-3 text-left text-sm font-black text-slate-100 active:scale-[0.98]">
                      {s.name}
                    </button>); })}
                </div>
              </div>)}
          </div>)}

        {/* Pytanie 2: Sklep */}
        {missingKind === 'vendor' && (<div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {vendorTiles.map(function (v) { return (<button key={v.vendor_hint} type="button" onClick={function () { return onSelectVendorTile(v); }} className="min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] hover:border-[#34d399] px-3.5 py-3 text-sm font-black text-slate-100 active:scale-[0.98] transition">
                  {v.label}
                </button>); })}
              <button type="button" onClick={onEnableCustomVendor} className={"min-h-[60px] rounded-2xl border px-3.5 py-3 text-sm font-black transition active:scale-[0.98] ".concat(customVendorMode
                ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]')}>
                Inny sklep…
              </button>
            </div>

            {customVendorMode && (<div className="space-y-2.5">
                <input type="text" value={vendorHint} onChange={function (e) { return onChangeVendorHint(e.target.value); }} placeholder="Wpisz nazwę sklepu / hurtowni..." className="w-full min-h-[52px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white"/>
                <button type="button" disabled={!vendorHint.trim()} onClick={onConfirmCustomVendor} className="w-full min-h-[56px] rounded-2xl bg-[#34d399] text-slate-950 text-base font-black disabled:opacity-40">
                  Dalej
                </button>
              </div>)}
          </div>)}

        {/* Pytanie 3: Typ dokumentu */}
        {missingKind === 'mode' && (<div className="grid grid-cols-1 gap-3">
            <button type="button" onClick={function () { return onSelectMode('WZ_DELIVERY'); }} className="min-h-[84px] rounded-3xl border-2 border-[#34d399]/60 bg-[#111b2e] hover:border-[#34d399] p-5 text-left flex items-center gap-4 active:scale-[0.98]">
              <span className="text-3xl">📦</span>
              <div>
                <div className="text-lg font-black text-[#34d399]">Na WZ</div>
                <div className="text-xs text-[#9fb3d1]">Odbiór towaru na dokument WZ</div>
              </div>
            </button>
            <button type="button" onClick={function () { return onSelectMode('DIRECT_KSEF'); }} className="min-h-[84px] rounded-3xl border-2 border-[#38bdf8]/60 bg-[#111b2e] hover:border-[#38bdf8] p-5 text-left flex items-center gap-4 active:scale-[0.98]">
              <span className="text-3xl">🧾</span>
              <div>
                <div className="text-lg font-black text-[#38bdf8]">Faktura KSeF</div>
                <div className="text-xs text-[#9fb3d1]">Zakup bezpośrednio na fakturę</div>
              </div>
            </button>
          </div>)}

        {/* Pytanie 4: Numer WZ */}
        {missingKind === 'wz_ref' && (<div className="space-y-3">
            <div className="flex gap-2">
              <input type="text" value={wzRef} onChange={function (e) { return onChangeWzRef(e.target.value.toUpperCase()); }} placeholder="np. WZP/1653" className="flex-1 min-h-[56px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 text-base font-black text-white"/>
              <button type="button" aria-label="Podyktuj numer WZ" onClick={onToggleRecordWzRef} className={"min-h-[56px] px-5 rounded-2xl border text-base font-black ".concat(recordingContext === 'WZ_REF'
                ? 'border-rose-400 bg-[#dc2626] text-white animate-pulse'
                : 'border-[#33415c] bg-[#111b2e] text-white')}>
                {recordingContext === 'WZ_REF' ? "".concat(recordingSec, "s") : '🎙️'}
              </button>
            </div>
          </div>)}
      </div>

      {missingKind === 'wz_ref' && (<WizardShell_1.BottomCta label={wzRef.trim() ? 'Dalej' : 'Pomiń numer WZ'} onClick={onFinishWzRef} variant="emerald"/>)}
    </main>);
}
function VoiceSummaryStep(_a) {
    var rawText = _a.rawText, onChangeRawText = _a.onChangeRawText, siteName = _a.siteName, isSiteCertain = _a.isSiteCertain, vendorHint = _a.vendorHint, isVendorOk = _a.isVendorOk, purchaseMode = _a.purchaseMode, wzRef = _a.wzRef, isModeOk = _a.isModeOk, parsedItems = _a.parsedItems, manualItemInput = _a.manualItemInput, onChangeManualItemInput = _a.onChangeManualItemInput, onAddManualItem = _a.onAddManualItem, onRemoveParsedItem = _a.onRemoveParsedItem, onEditField = _a.onEditField, recordingContext = _a.recordingContext, recordingSec = _a.recordingSec, isParsingAi = _a.isParsingAi, submitting = _a.submitting, onToggleFollowupRecord = _a.onToggleFollowupRecord, onSubmit = _a.onSubmit;
    var _b = (0, react_1.useState)(false), isEditingTranscript = _b[0], setIsEditingTranscript = _b[1];
    var _c = (0, react_1.useState)(false), isEditingItems = _c[0], setIsEditingItems = _c[1];
    var itemsText = parsedItems.length > 0
        ? parsedItems.map(function (i) { return (i.quantity ? "".concat(i.quantity, "x ").concat(i.name) : i.name); }).join(', ')
        : manualItemInput.trim() || 'Opcjonalnie (dotknij, aby dodać)';
    var docText = purchaseMode === 'WZ_DELIVERY'
        ? wzRef
            ? "Na WZ: ".concat(wzRef)
            : 'Na WZ'
        : purchaseMode === 'DIRECT_KSEF'
            ? 'Faktura KSeF'
            : 'Wybierz dokument';
    var isFollowupRec = recordingContext === 'FOLLOWUP';
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-3 pb-40">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Sprawdź i wyślij</h1>
          <p className="text-base text-[#9fb3d1]">Dotknij wiersza, aby coś zmienić</p>
        </div>

        {/* Podgląd i edycja transkrypcji głosu */}
        {(rawText || isEditingTranscript) && (<div className="rounded-2xl border border-[#33415c] bg-[#111b2e] px-3.5 py-2.5">
            {isEditingTranscript ? (<div className="space-y-2">
                <textarea rows={2} value={rawText} onChange={function (e) { return onChangeRawText(e.target.value); }} className="w-full rounded-xl border border-[#33415c] bg-[#0B1220] px-3 py-2 text-sm text-white"/>
                <button type="button" onClick={function () { return setIsEditingTranscript(false); }} className="text-xs font-black text-[#34d399]">
                  Gotowe ✓
                </button>
              </div>) : (<button type="button" onClick={function () { return setIsEditingTranscript(true); }} className="w-full text-left flex items-start justify-between gap-2">
                <p className="text-xs text-[#9fb3d1] line-clamp-2">„{rawText}”</p>
                <span className="text-xs font-bold text-[#9fb3d1] shrink-0">✏️</span>
              </button>)}
          </div>)}

        {/* Wiersz: Budowa */}
        <button type="button" onClick={function () { return onEditField('site'); }} className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Budowa</div>
            <div className={"text-base font-black truncate ".concat(isSiteCertain ? 'text-[#34d399]' : 'text-[#fbbf24]')}>
              {isSiteCertain ? "\u2713 ".concat(siteName) : 'Wybierz budowę'}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {/* Wiersz: Sklep */}
        <button type="button" onClick={function () { return onEditField('vendor'); }} className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Sklep</div>
            <div className={"text-base font-black truncate ".concat(isVendorOk ? 'text-[#34d399]' : 'text-[#fbbf24]')}>
              {isVendorOk ? "\u2713 ".concat(vendorHint) : 'Wybierz sklep (opcjonalnie)'}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {/* Wiersz: Dokument */}
        <button type="button" onClick={function () { return onEditField('mode'); }} className="w-full min-h-[60px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 flex items-center justify-between gap-3 text-left">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#9fb3d1]">Dokument</div>
            <div className={"text-base font-black truncate ".concat(isModeOk ? 'text-[#34d399]' : 'text-[#fbbf24]')}>
              {isModeOk ? "\u2713 ".concat(docText) : docText}
            </div>
          </div>
          <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
        </button>

        {purchaseMode === 'WZ_DELIVERY' && (<button type="button" onClick={function () { return onEditField('wz_ref'); }} className="w-full min-h-[56px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-2.5 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Numer WZ</div>
              <div className="text-sm font-black text-slate-100 truncate">
                {wzRef || 'Brak (opcjonalnie)'}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1]">Zmień</span>
          </button>)}

        {/* Wiersz: Co kupiłeś (rozwijane) */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button type="button" onClick={function () { return setIsEditingItems(function (v) { return !v; }); }} className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Co kupiłeś</div>
              <div className={"text-base font-black line-clamp-2 ".concat(parsedItems.length > 0 || manualItemInput.trim()
            ? 'text-[#34d399]'
            : 'text-[#9fb3d1]')}>
                {parsedItems.length > 0 ? "\u2713 ".concat(itemsText) : itemsText}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {isEditingItems ? 'Zwiń' : 'Edytuj'}
            </span>
          </button>

          {isEditingItems && (<div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] space-y-3">
              {parsedItems.length > 0 && (<div className="flex flex-wrap gap-1.5">
                  {parsedItems.map(function (it, idx) { return (<span key={"".concat(it.name, "-").concat(idx)} className="inline-flex items-center gap-1.5 rounded-full border border-[#34d399]/40 bg-[#34d399]/15 px-3 py-1 text-xs font-bold text-[#34d399]">
                      {it.quantity ? "".concat(it.quantity, " ").concat(it.unit || 'szt', " ") : ''}
                      {it.name}
                      <button type="button" aria-label={"Usu\u0144 ".concat(it.name)} onClick={function () { return onRemoveParsedItem(idx); }} className="hover:text-white">
                        ✕
                      </button>
                    </span>); })}
                </div>)}

              <button type="button" onClick={function () { return onAddManualItem('Różne materiały (bez szczegółów)'); }} className="w-full min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-xs font-bold text-slate-200">
                Różne materiały (bez szczegółów)
              </button>

              <div className="flex gap-2">
                <input type="text" value={manualItemInput} onChange={function (e) { return onChangeManualItemInput(e.target.value); }} onKeyDown={function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    onAddManualItem(manualItemInput);
                }
            }} placeholder="np. płyty OSB, pianka i kołki..." className="flex-1 min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-sm font-bold text-white"/>
                {manualItemInput.trim() && (<button type="button" onClick={function () { return onAddManualItem(manualItemInput); }} className="min-h-[48px] rounded-xl bg-[#34d399] px-4 text-xs font-black text-slate-950">
                    Dodaj
                  </button>)}
              </div>
            </div>)}
        </div>
      </div>

      <WizardShell_1.BottomCta label={submitting ? 'Wysyłanie...' : 'Wyślij meldunek'} disabled={!isSiteCertain || !isModeOk || submitting || isParsingAi || isFollowupRec} onClick={onSubmit} variant="emerald" secondaryLabel={isFollowupRec
            ? "Zako\u0144cz dogrywk\u0119 (".concat(recordingSec, "s)")
            : isParsingAi
                ? 'AI przetwarza...'
                : 'Dopowiedz głosem'} onSecondaryClick={onToggleFollowupRecord} secondaryDisabled={submitting || (isParsingAi && !isFollowupRec)}/>
    </main>);
}
