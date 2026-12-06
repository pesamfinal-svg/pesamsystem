'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InputMethodChoiceStep = InputMethodChoiceStep;
exports.InvoiceChoiceStep = InvoiceChoiceStep;
var react_1 = require("react");
function InputMethodChoiceStep(_a) {
    var title = _a.title, subtitle = _a.subtitle, photoLabel = _a.photoLabel, photoDesc = _a.photoDesc, voiceLabel = _a.voiceLabel, voiceDesc = _a.voiceDesc, _b = _a.accent, accent = _b === void 0 ? 'emerald' : _b, onChoosePhoto = _a.onChoosePhoto, onChooseVoice = _a.onChooseVoice, _c = _a.directVoiceRecording, directVoiceRecording = _c === void 0 ? false : _c, recordingContext = _a.recordingContext, _d = _a.recordingSec, recordingSec = _d === void 0 ? 0 : _d, _e = _a.isParsingAi, isParsingAi = _e === void 0 ? false : _e, _f = _a.isOnline, isOnline = _f === void 0 ? true : _f, _g = _a.hasRecordedParagonVoice, hasRecordedParagonVoice = _g === void 0 ? false : _g, onSaveParagonVoiceOffline = _a.onSaveParagonVoiceOffline;
    var borderAccent = accent === 'amber'
        ? 'border-[#fbbf24]/70 hover:border-[#fbbf24]'
        : 'border-[#34d399]/70 hover:border-[#34d399]';
    var titleAccent = accent === 'amber' ? 'text-[#fbbf24]' : 'text-[#34d399]';
    var isRecordingParagon = directVoiceRecording && recordingContext === 'PARAGON_VOICE';
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-black text-slate-100">{title}</h1>
        <p className="text-base text-[#9fb3d1]">{subtitle}</p>
      </div>

      {isParsingAi ? (<div className="flex-1 flex items-center justify-center">
          <div className="w-full min-h-[200px] rounded-3xl border border-[#fbbf24]/50 bg-[#111b2e] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="text-4xl animate-pulse">✨</span>
            <p className="text-lg font-black text-[#fbbf24]">AI analizuje wydatek...</p>
          </div>
        </div>) : (<div className="space-y-3.5">
          <button type="button" disabled={isRecordingParagon} onClick={onChoosePhoto} className={"w-full min-h-[120px] rounded-3xl border-2 bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg disabled:opacity-40 ".concat(borderAccent)}>
            <span className="text-4xl shrink-0">📷</span>
            <div className="min-w-0">
              <div className={"text-xl font-black ".concat(titleAccent)}>{photoLabel}</div>
              <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">{photoDesc}</p>
            </div>
          </button>

          {isRecordingParagon ? (<button type="button" onClick={onChooseVoice} className="w-full min-h-[140px] rounded-3xl border-2 border-rose-400 bg-[#dc2626] p-5 text-center flex flex-col items-center justify-center gap-2 active:scale-[0.98] transition shadow-xl animate-pulse">
              <span className="text-4xl">⏹️</span>
              <span className="text-xl font-black text-white">Zakończ ({recordingSec}s)</span>
              <span className="text-xs font-bold text-rose-100">
                Kliknij, gdy skończysz mówić
              </span>
            </button>) : (<button type="button" onClick={onChooseVoice} className="w-full min-h-[120px] rounded-3xl border-2 border-[#33415c] hover:border-slate-400 bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg">
              <span className="text-4xl shrink-0">🎙️</span>
              <div className="min-w-0">
                <div className="text-xl font-black text-slate-100">{voiceLabel}</div>
                <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">{voiceDesc}</p>
              </div>
            </button>)}

          {!isOnline && hasRecordedParagonVoice && onSaveParagonVoiceOffline && (<button type="button" onClick={onSaveParagonVoiceOffline} className="w-full min-h-[56px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black shadow-lg active:scale-[0.98]">
              Zapisz nagranie w kolejce offline
            </button>)}
        </div>)}
    </main>);
}
function InvoiceChoiceStep(_a) {
    var onSelectKsef = _a.onSelectKsef, onSelectPaper = _a.onSelectPaper;
    return (<main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-black text-slate-100">
          Jak zgłaszasz fakturę?
        </h1>
        <p className="text-base text-[#9fb3d1]">Wybierz formę dokumentu zakupu</p>
      </div>

      <div className="space-y-3.5">
        <button type="button" onClick={onSelectKsef} className="w-full min-h-[132px] rounded-3xl border-2 border-[#38bdf8]/70 hover:border-[#38bdf8] bg-[#111b2e] p-5 text-left flex items-start gap-4 active:scale-[0.98] transition shadow-lg">
          <span className="text-4xl shrink-0 pt-1">🎙️</span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xl font-black text-[#38bdf8]">Faktura na KSeF</span>
              <span className="rounded-full bg-[#38bdf8]/20 border border-[#38bdf8]/50 px-2.5 py-0.5 text-[10px] font-black text-[#38bdf8] shrink-0">
                ZALECANE
              </span>
            </div>
            <p className="text-sm text-[#9fb3d1] leading-snug">
              Powiedz głosem — bez zdjęcia i bez numeru. Spina się sama w oknie ±2 dni.
            </p>
          </div>
        </button>

        <button type="button" onClick={onSelectPaper} className="w-full min-h-[124px] rounded-3xl border-2 border-[#33415c] hover:border-slate-400 bg-[#111b2e] p-5 text-left flex items-center gap-4 active:scale-[0.98] transition shadow-lg">
          <span className="text-4xl shrink-0">📷</span>
          <div className="min-w-0">
            <div className="text-xl font-black text-slate-100">Papierowa</div>
            <p className="text-sm text-[#9fb3d1] mt-1 leading-snug">
              Zrób zdjęcie faktury od ręki (1 lub wiele stron + sprawdzenie odczytu).
            </p>
          </div>
        </button>
      </div>
    </main>);
}
