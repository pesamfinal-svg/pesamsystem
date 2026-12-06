'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocPreviewStep = DocPreviewStep;
var react_1 = require("react");
var WizardShell_1 = require("./WizardShell");
function DocPreviewStep(_a) {
    var _b, _c, _d, _e, _f;
    var docType = _a.docType, docPayloads = _a.docPayloads, activeDocIdx = _a.activeDocIdx, onSelectDocIdx = _a.onSelectDocIdx, wzRef = _a.wzRef, eventDate = _a.eventDate, recordingContext = _a.recordingContext, recordingSec = _a.recordingSec, onChangeWzRef = _a.onChangeWzRef, onToggleRecordDocNumber = _a.onToggleRecordDocNumber, onChangeSeller = _a.onChangeSeller, onChangeIssueDate = _a.onChangeIssueDate, onChangeTotalNet = _a.onChangeTotalNet, onChangeItem = _a.onChangeItem, onNext = _a.onNext, _g = _a.accent, accent = _g === void 0 ? 'emerald' : _g;
    var _h = (0, react_1.useState)(null), openRow = _h[0], setOpenRow = _h[1];
    var docPayload = docPayloads[activeDocIdx] || docPayloads[0];
    if (!docPayload)
        return null;
    var toggleRow = function (row) {
        setOpenRow(function (prev) { return (prev === row ? null : row); });
    };
    var effectiveDocNumber = docPayloads.length === 1 ? wzRef || docPayload.document.number : docPayload.document.number;
    var docNumberDisplay = effectiveDocNumber || 'Brak numeru (dotknij)';
    var issueDateDisplay = docPayload.document.issue_date || eventDate;
    var sellerDisplay = ((_b = docPayload.document.seller) === null || _b === void 0 ? void 0 : _b.name) || 'Brak sprzedawcy (dotknij)';
    var totalNet = (_d = (_c = docPayload.totals) === null || _c === void 0 ? void 0 : _c.total_net) !== null && _d !== void 0 ? _d : 0;
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-3 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">
            {docPayloads.length > 1
            ? "Sprawd\u017A odczyt (".concat(docPayloads.length, " dok.)")
            : 'Sprawdź odczyt'}
          </h1>
          <p className="text-base text-[#9fb3d1]">Dotknij wiersza, jeśli trzeba coś poprawić</p>
        </div>

        {/* Przełącznik dokumentów, jeśli na zdjęciach było więcej niż 1 WZ / Faktura */}
        {docPayloads.length > 1 && (<div className="flex gap-2 overflow-x-auto pb-1">
            {docPayloads.map(function (d, i) {
                var _a;
                var active = i === activeDocIdx;
                var label = ((_a = d.document) === null || _a === void 0 ? void 0 : _a.number) || "Dok. ".concat(i + 1);
                return (<button key={"".concat(label, "-").concat(i)} type="button" onClick={function () {
                        onSelectDocIdx(i);
                        setOpenRow(null);
                    }} className={"min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-black transition ".concat(active
                        ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                        : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]')}>
                  {i + 1}. {label}
                </button>);
            })}
          </div>)}

        {/* Wiersz 1: Numer WZ / Faktury */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button type="button" onClick={function () { return toggleRow('number'); }} className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">
                {docType === 'WZ' ? 'Numer WZ' : 'Numer faktury'}
              </div>
              <div className={"text-base font-black truncate ".concat(effectiveDocNumber ? 'text-[#34d399]' : 'text-[#fbbf24]')}>
                {docNumberDisplay}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'number' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'number' && (<div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] flex gap-2">
              <input type="text" value={effectiveDocNumber || ''} onChange={function (e) { return onChangeWzRef(e.target.value.toUpperCase()); }} placeholder="Wpisz lub podyktuj numer..." className="flex-1 min-w-0 min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-black text-white"/>
              <button type="button" aria-label="Podyktuj numer dokumentu" onClick={onToggleRecordDocNumber} className={"min-h-[52px] px-4 rounded-xl border text-sm font-black shrink-0 ".concat(recordingContext === 'DOC_NUMBER_VOICE'
                ? 'border-rose-400 bg-[#dc2626] text-white animate-pulse'
                : 'border-[#33415c] bg-[#111b2e] text-slate-100')}>
                {recordingContext === 'DOC_NUMBER_VOICE' ? "".concat(recordingSec, "s") : '🎙️'}
              </button>
            </div>)}
        </div>

        {/* Wiersz 2: Data wystawienia */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button type="button" onClick={function () { return toggleRow('date'); }} className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Data wystawienia</div>
              <div className="text-base font-black text-slate-100">{issueDateDisplay}</div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'date' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'date' && (<div className="border-t border-[#33415c] p-3.5 bg-[#0B1220]">
              <input type="date" value={issueDateDisplay} onChange={function (e) { return onChangeIssueDate(e.target.value); }} className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-bold text-white"/>
            </div>)}
        </div>

        {/* Wiersz 3: Sprzedawca */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button type="button" onClick={function () { return toggleRow('seller'); }} className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">Sprzedawca</div>
              <div className={"text-base font-black truncate ".concat(((_e = docPayload.document.seller) === null || _e === void 0 ? void 0 : _e.name) ? 'text-slate-100' : 'text-[#fbbf24]')}>
                {sellerDisplay}
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'seller' ? 'Zwiń' : 'Popraw'}
            </span>
          </button>
          {openRow === 'seller' && (<div className="border-t border-[#33415c] p-3.5 bg-[#0B1220]">
              <input type="text" value={((_f = docPayload.document.seller) === null || _f === void 0 ? void 0 : _f.name) || ''} onChange={function (e) { return onChangeSeller(e.target.value); }} placeholder="Nazwa hurtowni / sprzedawcy" className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3.5 text-base font-bold text-white"/>
            </div>)}
        </div>

        {/* Wiersz 4: Pozycje + łączne netto */}
        <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] overflow-hidden">
          <button type="button" onClick={function () { return toggleRow('items'); }} className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#9fb3d1]">
                Pozycje ({docPayload.items.length})
              </div>
              <div className="text-base font-black text-[#34d399]">
                Netto: {totalNet.toFixed(2)} zł
              </div>
            </div>
            <span className="text-xs font-bold text-[#9fb3d1] shrink-0">
              {openRow === 'items' ? 'Zwiń' : 'Rozwiń i edytuj'}
            </span>
          </button>

          {openRow === 'items' && (<div className="border-t border-[#33415c] p-3.5 bg-[#0B1220] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#9fb3d1]">Suma netto (zł):</span>
                <input type="number" step="0.01" value={totalNet} onChange={function (e) { return onChangeTotalNet(parseFloat(e.target.value) || 0); }} className="w-32 min-w-0 min-h-[48px] rounded-xl border border-[#33415c] bg-[#111b2e] px-3 text-right text-sm font-black text-[#34d399]"/>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                {docPayload.items.map(function (it, idx) {
                var _a;
                return (<div key={"".concat(it.lp, "-").concat(idx)} className="rounded-xl border border-[#33415c] bg-[#111b2e] p-2.5 space-y-2">
                    <input type="text" value={it.raw_name} onChange={function (e) { return onChangeItem(idx, { raw_name: e.target.value }); }} className="w-full min-h-[40px] bg-transparent text-sm font-bold text-white border-b border-[#33415c] pb-1 outline-none"/>
                    {it.ocr_raw_name && it.ocr_raw_name !== it.raw_name && (<div className="flex items-center justify-between gap-2 text-[11px] text-[#9fb3d1]">
                        <span className="truncate">OCR: {it.ocr_raw_name}</span>
                        <button type="button" onClick={function () { return onChangeItem(idx, { raw_name: it.ocr_raw_name }); }} className="shrink-0 font-bold text-[#fbbf24] hover:underline">
                          Przywróć
                        </button>
                      </div>)}
                    <div className="flex items-center gap-2">
                      <input type="number" step="0.01" value={it.quantity} onChange={function (e) {
                        return onChangeItem(idx, { quantity: parseFloat(e.target.value) || 0 });
                    }} aria-label="Ilość" className="w-16 min-w-0 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2 text-sm font-bold text-white text-center"/>
                      <input type="text" value={it.raw_unit} onChange={function (e) { return onChangeItem(idx, { raw_unit: e.target.value }); }} aria-label="Jednostka" className="w-14 min-w-0 min-h-[44px] rounded-lg border border-[#33415c] bg-[#0B1220] px-2 text-sm text-slate-200 text-center"/>
                      <div className="flex-1 min-w-0 flex items-center gap-1 rounded-lg border border-[#33415c] bg-[#0B1220] px-2.5 min-h-[44px]">
                        <input type="number" step="0.01" placeholder="0.00" value={(_a = it.total_net) !== null && _a !== void 0 ? _a : ''} onChange={function (e) {
                        return onChangeItem(idx, {
                            total_net: e.target.value === '' ? null : parseFloat(e.target.value),
                        });
                    }} aria-label="Kwota netto pozycji" className="w-full min-w-0 bg-transparent text-right text-sm font-mono font-bold text-[#34d399] outline-none"/>
                        <span className="text-[11px] font-bold text-[#9fb3d1] shrink-0">zł</span>
                      </div>
                    </div>
                  </div>);
            })}
              </div>
            </div>)}
        </div>
      </div>

      <WizardShell_1.BottomCta label={docPayloads.length > 1 ? "Wszystko si\u0119 zgadza (".concat(docPayloads.length, " dok.)") : 'Wszystko się zgadza'} onClick={onNext} variant={accent}/>
    </main>);
}
