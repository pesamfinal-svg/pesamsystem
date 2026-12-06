'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VoiceNoteStep = VoiceNoteStep;
var react_1 = require("react");
var WizardShell_1 = require("./WizardShell");
function VoiceNoteStep(_a) {
    var driverNoteComment = _a.driverNoteComment, onChangeComment = _a.onChangeComment, _b = _a.availableDocNumbers, availableDocNumbers = _b === void 0 ? [] : _b, _c = _a.selectedDocNumber, selectedDocNumber = _c === void 0 ? '' : _c, onSelectDocNumber = _a.onSelectDocNumber, recordingContext = _a.recordingContext, recordingSec = _a.recordingSec, isParsingAi = _a.isParsingAi, submitting = _a.submitting, onToggleRecord = _a.onToggleRecord, onSendWithNote = _a.onSendWithNote, onSendWithoutNote = _a.onSendWithoutNote, _d = _a.accent, accent = _d === void 0 ? 'emerald' : _d;
    var isRecording = recordingContext === 'DOC_NOTE_VOICE';
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-5 pb-36">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-black text-slate-100">Dodać opis?</h1>
          <p className="text-base text-[#9fb3d1]">
            Nagraj krótką wiadomość dla biura (opcjonalnie)
          </p>
        </div>

        {availableDocNumbers.length > 1 && onSelectDocNumber && (<div className="space-y-1.5">
            <div className="text-xs font-bold text-[#9fb3d1]">Którego dokumentu dotyczy opis?</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={function () { return onSelectDocNumber(''); }} className={"min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-black transition ".concat(!selectedDocNumber
                ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]')}>
                Wszystkie ({availableDocNumbers.length})
              </button>
              {availableDocNumbers.map(function (num) {
                var active = selectedDocNumber === num;
                return (<button key={num} type="button" onClick={function () { return onSelectDocNumber(num); }} className={"min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-black transition ".concat(active
                        ? 'border-[#34d399] bg-[#34d399]/20 text-[#34d399]'
                        : 'border-[#33415c] bg-[#111b2e] text-[#9fb3d1]')}>
                    {num}
                  </button>);
            })}
            </div>
          </div>)}

        {isParsingAi ? (<div className="w-full min-h-[160px] rounded-3xl border border-[#34d399]/50 bg-[#111b2e] flex flex-col items-center justify-center gap-2 p-6 text-center">
            <span className="text-3xl animate-pulse">✨</span>
            <span className="text-base font-black text-[#34d399]">AI zapisuje transkrypcję...</span>
          </div>) : (<button type="button" onClick={onToggleRecord} className={"w-full min-h-[160px] rounded-3xl border-2 p-6 flex flex-col items-center justify-center gap-2 active:scale-[0.98] transition shadow-xl ".concat(isRecording
                ? 'border-rose-400 bg-[#dc2626] text-white animate-pulse'
                : 'border-[#33415c] bg-[#111b2e] hover:border-[#34d399] text-slate-100')}>
            <span className="text-4xl">{isRecording ? '⏹️' : '🎙️'}</span>
            <span className="text-xl font-black">
              {isRecording ? "Zako\u0144cz (".concat(recordingSec, "s)") : 'Nagraj opis głosowy'}
            </span>
            <span className="text-xs font-bold opacity-80">
              {isRecording
                ? 'Kliknij, gdy skończysz mówić'
                : 'np. „lampa LED do zwróconej uszkodzonej z budowy”'}
            </span>
          </button>)}

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#9fb3d1]" htmlFor="doc-note-textarea">
            Lub wpisz / popraw tekst opisu:
          </label>
          <textarea id="doc-note-textarea" rows={3} value={driverNoteComment} onChange={function (e) { return onChangeComment(e.target.value); }} placeholder="Opcjonalna notatka do dokumentu..." className="w-full rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-sm text-white placeholder:text-[#9fb3d1]/50"/>
        </div>
      </div>

      <WizardShell_1.BottomCta label={submitting ? 'Wysyłanie do biura...' : 'Wyślij do biura'} disabled={submitting || isParsingAi || isRecording} onClick={onSendWithNote} variant={accent} secondaryLabel="Wyślij bez opisu" onSecondaryClick={onSendWithoutNote} secondaryDisabled={submitting || isParsingAi || isRecording}/>
    </main>);
}
