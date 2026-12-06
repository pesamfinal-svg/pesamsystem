// src/components/biuro/BiuroOriginalViewer.tsx
'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = BiuroOriginalViewer;
var react_1 = require("react");
function BiuroOriginalViewer(_a) {
    var _b;
    var target = _a.target, onClose = _a.onClose;
    var _c = (0, react_1.useState)(false), expanded = _c[0], setExpanded = _c[1];
    if (!target)
        return null;
    var previewUrl = "/api/biuro/document-preview?path=".concat(encodeURIComponent(target.storagePath));
    var isImage = ((_b = target.mimeType) === null || _b === void 0 ? void 0 : _b.startsWith('image/')) ||
        /\.(png|jpe?g|webp)$/i.test(target.storagePath);
    return (<div className={"fixed right-4 bottom-4 z-[60] bg-white rounded-2xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden transition-all ".concat(expanded
            ? 'top-4 left-4 sm:left-auto sm:w-[76vw] max-w-6xl'
            : 'top-16 w-[92vw] sm:w-[540px] md:w-[620px]')}>
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Podgląd oryginału
          </div>
          <div className="text-xs font-bold truncate">
            {target.title || target.fileName}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 border border-slate-700">
            Otwórz w nowej karcie ↗
          </a>
          <button type="button" onClick={function () { return setExpanded(function (v) { return !v; }); }} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 border border-slate-700 cursor-pointer">
            {expanded ? 'Zmniejsz' : 'Powiększ'}
          </button>
          <button type="button" onClick={onClose} className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600 text-xs font-bold flex items-center justify-center cursor-pointer" title="Zamknij podgląd">
            ✕
          </button>
        </div>
      </div>

      <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-2">
        {isImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={target.fileName} className="max-w-full max-h-full object-contain rounded shadow"/>) : (<iframe src={previewUrl} title={target.fileName} className="w-full h-full min-h-[400px] rounded border border-slate-200 bg-white"/>)}
      </div>
    </div>);
}
