'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ParagonPreviewStep = ParagonPreviewStep;
exports.ParagonCategoryStep = ParagonCategoryStep;
var react_1 = require("react");
var WizardShell_1 = require("./WizardShell");
var types_1 = require("./types");
function ParagonPreviewStep(_a) {
    var receiptPreview = _a.receiptPreview, driverNoteComment = _a.driverNoteComment, onChangeAmount = _a.onChangeAmount, onChangeVendor = _a.onChangeVendor, onChangeDescription = _a.onChangeDescription, onChangeComment = _a.onChangeComment, onNext = _a.onNext;
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Sprawdź paragon</h1>
          <p className="text-base text-[#9fb3d1]">Popraw kwotę lub opis, jeśli trzeba</p>
        </div>

        {/* Kwota brutto jako największy element ekranu (36px bold) */}
        <div className="rounded-3xl border border-[#fbbf24]/50 bg-[#111b2e] p-4 space-y-1.5">
          <label className="block text-xs font-black uppercase tracking-wider text-[#9fb3d1]">
            Kwota brutto (PLN)
          </label>
          <div className="flex items-baseline gap-2">
            <input type="number" step="0.01" value={receiptPreview.amount_gross} onChange={function (e) { return onChangeAmount(parseFloat(e.target.value) || 0); }} className="w-full min-h-[56px] rounded-2xl border border-[#33415c] bg-[#0B1220] px-4 text-[36px] leading-none font-black text-[#fbbf24]"/>
            <span className="text-xl font-black text-[#9fb3d1] shrink-0">zł</span>
          </div>
        </div>

        <div className="rounded-3xl border border-[#33415c] bg-[#111b2e] p-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#9fb3d1] mb-1">Sklep</label>
            <input type="text" value={receiptPreview.vendor_name || ''} onChange={function (e) { return onChangeVendor(e.target.value); }} placeholder="Nazwa sklepu / stacji" className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3.5 text-base font-bold text-white"/>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9fb3d1] mb-1">
              Opis (opcjonalnie)
            </label>
            <input type="text" value={receiptPreview.description} onChange={function (e) { return onChangeDescription(e.target.value); }} placeholder="Co zostało kupione..." className="w-full min-h-[52px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3.5 text-base font-bold text-white"/>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#9fb3d1] mb-1">
              Dodatkowa notatka (opcjonalnie)
            </label>
            <textarea rows={2} value={driverNoteComment} onChange={function (e) { return onChangeComment(e.target.value); }} placeholder="Dodatkowy kontekst dla konserwatora / biura..." className="w-full rounded-xl border border-[#33415c] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white"/>
          </div>
        </div>
      </div>

      <WizardShell_1.BottomCta label="Dalej" onClick={onNext} variant="amber"/>
    </main>);
}
function ParagonCategoryStep(_a) {
    var selectedCategory = _a.selectedCategory, submitting = _a.submitting, onSelectCategory = _a.onSelectCategory, onSubmit = _a.onSubmit;
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-4 pb-28">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">
            Co to za wydatek?
          </h1>
          <p className="text-base text-[#9fb3d1]">Wybierz jedną kategorię</p>
        </div>

        <div className="flex flex-col gap-2.5">
          {types_1.RECEIPT_CATEGORIES.map(function (cat) {
            var active = selectedCategory === cat;
            return (<button key={cat} type="button" onClick={function () { return onSelectCategory(cat); }} className={"w-full min-h-[60px] rounded-2xl border-2 px-4 py-3 text-left flex items-center justify-between transition active:scale-[0.98] ".concat(active
                    ? 'border-[#fbbf24] bg-[#fbbf24]/20 text-[#fbbf24]'
                    : 'border-[#33415c] bg-[#111b2e] text-slate-100 hover:border-slate-500')}>
                <span className="text-base font-black">{types_1.CATEGORY_LABELS[cat]}</span>
                <span className="text-xs font-black uppercase tracking-wider opacity-80">
                  {active ? 'Wybrano ✓' : cat}
                </span>
              </button>);
        })}
        </div>
      </div>

      <WizardShell_1.BottomCta label={submitting ? 'Wysyłanie paragonu...' : 'Wyślij paragon'} disabled={submitting} onClick={onSubmit} variant="amber"/>
    </main>);
}
