// src/app/(dashboard)/dashboard/tarnow-archive/page.tsx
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
exports.default = TarnowArchivePage;
var react_1 = require("react");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var AuthContext_1 = require("@/lib/auth/AuthContext");
/* ─── Pomocnicze: ekstrakcja klatek z wideo ─────────────── */
function extractFrames(videoUrl_1) {
    return __awaiter(this, arguments, void 0, function (videoUrl, maxFrames) {
        if (maxFrames === void 0) { maxFrames = 40; }
        return __generator(this, function (_a) {
            return [2 /*return*/, new Promise(function (resolve, reject) {
                    var video = document.createElement('video');
                    video.crossOrigin = 'anonymous';
                    video.preload = 'metadata';
                    video.muted = true;
                    video.playsInline = true;
                    video.style.position = 'fixed';
                    video.style.opacity = '0';
                    video.style.pointerEvents = 'none';
                    document.body.appendChild(video);
                    var canvas = document.createElement('canvas');
                    canvas.width = 480;
                    canvas.height = 360;
                    var ctx = canvas.getContext('2d');
                    var frames = [];
                    var frameIndex = 0;
                    var intervals = [];
                    var cleanup = function () {
                        document.body.removeChild(video);
                    };
                    video.onloadedmetadata = function () {
                        var duration = video.duration;
                        if (!duration || duration === Infinity) {
                            cleanup();
                            resolve([]);
                            return;
                        }
                        // Zbieramy klatki co X sekund
                        var count = Math.min(maxFrames, Math.max(5, Math.floor(duration / 3)));
                        intervals = Array.from({ length: count }, function (_, i) {
                            return (i / (count - 1)) * Math.max(duration - 0.5, 0.1);
                        });
                        var captureNext = function () {
                            if (frameIndex >= intervals.length) {
                                cleanup();
                                resolve(frames);
                                return;
                            }
                            video.currentTime = intervals[frameIndex];
                        };
                        video.onseeked = function () {
                            try {
                                ctx.drawImage(video, 0, 0, 480, 360);
                                var dataUrl = canvas.toDataURL('image/jpeg', 0.6);
                                // Oddaj tylko sam base64 (bez prefixu)
                                frames.push(dataUrl.split(',')[1]);
                            }
                            catch (_a) {
                                // Pomiń klatkę jeśli CORS blokuje
                            }
                            frameIndex++;
                            captureNext();
                        };
                        captureNext();
                    };
                    video.onerror = function () {
                        cleanup();
                        reject(new Error('Nie można załadować wideo do ekstrakcji klatek'));
                    };
                    video.src = videoUrl;
                    video.load();
                })];
        });
    });
}
/* ─── Główny komponent ──────────────────────────────────── */
function TarnowArchivePage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)('list'), activeTab = _a[0], setActiveTab = _a[1];
    /* ── Gotowe teczki ── */
    var _b = (0, react_1.useState)([]), teczki = _b[0], setTeczki = _b[1];
    var _c = (0, react_1.useState)(true), loadingTeczki = _c[0], setLoadingTeczki = _c[1];
    var _d = (0, react_1.useState)(''), searchQuery = _d[0], setSearchQuery = _d[1];
    var _e = (0, react_1.useState)(null), downloadingId = _e[0], setDownloadingId = _e[1];
    var _f = (0, react_1.useState)(null), editingTeczka = _f[0], setEditingTeczka = _f[1];
    var _g = (0, react_1.useState)(false), savingEdit = _g[0], setSavingEdit = _g[1];
    /* ── Oczekujące teczki (DO_PRZETWORZENIA) ── */
    var _h = (0, react_1.useState)([]), pendingTeczki = _h[0], setPendingTeczki = _h[1];
    var _j = (0, react_1.useState)(true), loadingPending = _j[0], setLoadingPending = _j[1];
    // Stan analizy per teczka: id -> { analyzing, error, formData }
    var _k = (0, react_1.useState)({}), pendingAnalysis = _k[0], setPendingAnalysis = _k[1];
    var _l = (0, react_1.useState)(null), savingPendingId = _l[0], setSavingPendingId = _l[1];
    /* ── Zakładka 'new': wgraj z PC ── */
    var _m = (0, react_1.useState)(null), videoFile = _m[0], setVideoFile = _m[1];
    var _o = (0, react_1.useState)(null), videoPreviewUrl = _o[0], setVideoPreviewUrl = _o[1];
    var _p = (0, react_1.useState)(false), analyzing = _p[0], setAnalyzing = _p[1];
    var _q = (0, react_1.useState)(null), uploadError = _q[0], setUploadError = _q[1];
    var _r = (0, react_1.useState)(null), formData = _r[0], setFormData = _r[1];
    var dataWypelnienia = (0, react_1.useState)(function () { return new Date().toISOString().split('T')[0]; })[0];
    var _s = (0, react_1.useState)(false), savingNew = _s[0], setSavingNew = _s[1];
    var captureInputRef = (0, react_1.useRef)(null);
    var fileInputRef = (0, react_1.useRef)(null);
    /* ══ Firestore: Wszystkie teczki (bez wymagania indeksów composite) ══ */
    (0, react_1.useEffect)(function () {
        var unsub = (0, firestore_1.onSnapshot)((0, firestore_1.collection)(config_1.db, 'tarnow_archive'), function (snap) {
            var rawItems = snap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
            // Sortujemy po createdAt malejąco
            rawItems.sort(function (a, b) {
                var timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                var timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                return timeB - timeA;
            });
            var readyList = [];
            var pendingList = [];
            for (var _i = 0, rawItems_1 = rawItems; _i < rawItems_1.length; _i++) {
                var data = rawItems_1[_i];
                if (data.status === 'DO_PRZETWORZENIA') {
                    pendingList.push({
                        id: data.id,
                        pracownik: data.pracownik || '',
                        videoUrl: data.videoUrl || '',
                        videoPath: data.videoPath,
                        videoSizeMb: data.videoSizeMb,
                        createdBy: data.createdBy || '',
                        createdAt: data.createdAt || '',
                        status: 'DO_PRZETWORZENIA',
                    });
                }
                else {
                    readyList.push({
                        id: data.id,
                        pracownik: data.pracownik || 'Bez nazwiska',
                        teczkaOpis: data.teczkaOpis || 'Teczka akt osobowych',
                        dataOd: data.dataOd || '',
                        dataDo: data.dataDo || '',
                        dokumenty: data.dokumenty || [],
                        uwagi: data.uwagi || '',
                        dataWypelnienia: data.dataWypelnienia || new Date().toISOString().split('T')[0],
                        createdBy: data.createdBy || '',
                        createdAt: data.createdAt || '',
                    });
                }
            }
            setPendingTeczki(pendingList);
            setTeczki(readyList);
            setLoadingPending(false);
            setLoadingTeczki(false);
        }, function (err) {
            console.error('Błąd pobierania bazy teczek:', err);
            setLoadingPending(false);
            setLoadingTeczki(false);
        });
        return function () { return unsub(); };
    }, []);
    /* ── Drukuj / Otwórz PDF wg wzoru Oświadczenia ── */
    var printOswiadczeniePdf = function (item) {
        var formattedDate = item.dataWypelnienia
            ? new Date(item.dataWypelnienia).toLocaleDateString('pl-PL')
            : new Date().toLocaleDateString('pl-PL');
        var docsListHtml = item.dokumenty.map(function (dok, idx) {
            var count = dok.ilosc > 1 ? " (".concat(dok.ilosc, " szt.)") : '';
            var uwagi = dok.uwagi ? " <span style=\"color:#555;\">\u2014 ".concat(dok.uwagi, "</span>") : '';
            return "<li style=\"margin-bottom: 5px; padding-left: 4px;\"><strong>".concat(dok.nazwa, "</strong>").concat(count).concat(uwagi, "</li>");
        }).join('');
        var html = "<!DOCTYPE html>\n<html lang=\"pl\">\n<head>\n  <meta charset=\"utf-8\">\n  <title>O\u015Bwiadczenie - ".concat(item.pracownik, "</title>\n  <style>\n    @page { size: A4; margin: 22mm 22mm 22mm 22mm; }\n    body {\n      font-family: Calibri, 'Segoe UI', Arial, sans-serif;\n      font-size: 11.5pt;\n      line-height: 1.45;\n      color: #000;\n      background: #fff;\n      margin: 0;\n      padding: 0;\n    }\n    .text-right { text-align: right; }\n    .text-center { text-align: center; }\n    .bold { font-weight: bold; }\n    .title-main { font-size: 14pt; font-weight: bold; margin-top: 18px; margin-bottom: 4px; text-transform: uppercase; }\n    .title-sub { font-size: 11.5pt; font-weight: bold; margin-bottom: 24px; }\n    .section-p { margin-bottom: 12px; }\n    ol { margin-top: 8px; margin-bottom: 18px; padding-left: 28px; }\n    .warning-box {\n      margin-top: 24px;\n      margin-bottom: 26px;\n      padding: 10px 14px;\n      border-top: 1px solid #ccc;\n      border-bottom: 1px solid #ccc;\n      color: #b91c1c;\n      font-weight: bold;\n      font-size: 10.5pt;\n      line-height: 1.4;\n    }\n    .signature-box {\n      margin-top: 45px;\n      text-align: right;\n    }\n    .signature-line {\n      display: inline-block;\n      text-align: center;\n      width: 320px;\n    }\n    .dots { letter-spacing: 2px; }\n    .sig-caption { font-size: 9.5pt; color: #333; margin-top: 4px; }\n    @media print {\n      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }\n    }\n  </style>\n</head>\n<body>\n  <div class=\"text-right\">D\u0119bica, dnia ").concat(formattedDate, " r.</div>\n\n  <div class=\"text-center\">\n    <div class=\"title-main\">O\u015AWIADCZENIE w\u0142a\u015Bciciela</div>\n    <div class=\"title-sub\">o przej\u0119ciu odpowiedzialno\u015Bci za dokumenty i ich stan</div>\n  </div>\n\n  <div class=\"section-p\">\n    Ja, ni\u017Cej podpisany/a: <strong>").concat(item.pracownik || '......................................................', "</strong> ur. ..........................................<br>\n    Seria i numer dowodu osobistego / PESEL: ....................................................<br>\n    niniejszym o\u015Bwiadczam, \u017Ce w dniu .............................2026 r. przyj\u0105\u0142em/am do swojej dyspozycji dokumenty wyszczeg\u00F3lnione w poni\u017Cszym zestawieniu:\n  </div>\n\n  <ol>\n    ").concat(docsListHtml || '<li>Dokumentacja pracownicza</li>', "\n  </ol>\n\n  <div class=\"section-p bold\">W zwi\u0105zku z powy\u017Cszym o\u015Bwiadczam, \u017Ce:</div>\n  <div style=\"padding-left: 14px; margin-bottom: 8px;\">\n    \u2013 w momencie odbioru zapozna\u0142em/am si\u0119 ze stanem technicznym i wizualnym dokument\u00F3w i nie wnosz\u0119 do ich stanu \u017Cadnych zastrze\u017Ce\u0144\n  </div>\n  <div style=\"padding-left: 14px; margin-bottom: 8px;\">\n    \u2013 bior\u0119 <strong>pe\u0142n\u0105 odpowiedzialno\u015B\u0107</strong> za odebrane dokumenty\n  </div>\n  <div style=\"padding-left: 14px; margin-bottom: 12px;\">\n    \u2013 akceptuj\u0119 fakt, i\u017C strona przekazuj\u0105ca nie mia\u0142a wp\u0142ywu na spos\u00F3b, ilo\u015B\u0107, wady ukryte, ewentualne braki w dokumentacji, b\u0142\u0119dy w tre\u015Bci ani naturalne zniszczenie i nie b\u0119d\u0119 wnosi\u0142/a w przysz\u0142o\u015Bci \u017Cadnych roszcze\u0144 w zwi\u0105zku z powy\u017Cszym.\n  </div>\n\n  <div class=\"warning-box\">\n    UWAGA: Informujemy, i\u017C dokumentacja pracownicza po PSS SPO\u0141EM Tarn\u00F3w zosta\u0142a przekazana w ca\u0142o\u015Bci, a w naszym posiadaniu nie znajduj\u0105 si\u0119 ju\u017C \u017Cadne inne materia\u0142y dotycz\u0105ce tej sprawy.\n  </div>\n\n  <div class=\"signature-box\">\n    <div class=\"signature-line\">\n      <div class=\"dots\">.........................................................................</div>\n      <div class=\"sig-caption\">(czytelny podpis osoby sk\u0142adaj\u0105cej o\u015Bwiadczenie)</div>\n    </div>\n  </div>\n\n  <script>\n    window.onload = function() {\n      setTimeout(function() { window.print(); }, 250);\n    };\n  </script>\n</body>\n</html>");
        var printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.open();
            printWindow.document.write(html);
            printWindow.document.close();
        }
    };
    /* ── Pobierz DOCX ── */
    var downloadDocxForTeczka = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var res, e, blob, url, a, name_1, err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setDownloadingId(item.id);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 6, 7, 8]);
                    return [4 /*yield*/, fetch('/api/tarnow-generate-docx', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                pracownik: item.pracownik,
                                teczkaOpis: item.teczkaOpis,
                                dataOd: item.dataOd,
                                dataDo: item.dataDo,
                                dokumenty: item.dokumenty,
                                uwagi: item.uwagi,
                                dataWypelnienia: item.dataWypelnienia,
                            }),
                        })];
                case 2:
                    res = _a.sent();
                    if (!!res.ok) return [3 /*break*/, 4];
                    return [4 /*yield*/, res.json()];
                case 3:
                    e = _a.sent();
                    throw new Error(e.error || 'Błąd generowania');
                case 4: return [4 /*yield*/, res.blob()];
                case 5:
                    blob = _a.sent();
                    url = URL.createObjectURL(blob);
                    a = document.createElement('a');
                    name_1 = item.pracownik
                        ? "archiwum-".concat(item.pracownik.replace(/\s+/g, '-').toLowerCase(), ".docx")
                        : 'archiwum-tarnow.docx';
                    a.href = url;
                    a.download = name_1;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    return [3 /*break*/, 8];
                case 6:
                    err_1 = _a.sent();
                    alert(err_1 instanceof Error ? err_1.message : 'Błąd pobierania pliku');
                    return [3 /*break*/, 8];
                case 7:
                    setDownloadingId(null);
                    return [7 /*endfinally*/];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    /* ── Usuń teczkę ── */
    var handleDeleteTeczka = function (id, name) { return __awaiter(_this, void 0, void 0, function () {
        var err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!confirm("Usun\u0105\u0107 teczk\u0119 \"".concat(name, "\"?")))
                        return [2 /*return*/];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, (0, firestore_1.deleteDoc)((0, firestore_1.doc)(config_1.db, 'tarnow_archive', id))];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    alert('Błąd: ' + (err_2 instanceof Error ? err_2.message : String(err_2)));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    /* ── Edycja gotowej teczki ── */
    var handleSaveEdit = function () { return __awaiter(_this, void 0, void 0, function () {
        var err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!editingTeczka)
                        return [2 /*return*/];
                    setSavingEdit(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, 'tarnow_archive', editingTeczka.id), {
                            pracownik: editingTeczka.pracownik,
                            teczkaOpis: editingTeczka.teczkaOpis,
                            dataOd: editingTeczka.dataOd,
                            dataDo: editingTeczka.dataDo,
                            dokumenty: editingTeczka.dokumenty,
                            uwagi: editingTeczka.uwagi,
                            dataWypelnienia: editingTeczka.dataWypelnienia,
                        })];
                case 2:
                    _a.sent();
                    setEditingTeczka(null);
                    return [3 /*break*/, 5];
                case 3:
                    err_3 = _a.sent();
                    alert('Błąd zapisu: ' + (err_3 instanceof Error ? err_3.message : String(err_3)));
                    return [3 /*break*/, 5];
                case 4:
                    setSavingEdit(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    /* ══════════════════════════════════════════
       LOGIKA: Analizuj oczekującą teczkę z AI
    ══════════════════════════════════════════ */
    var analyzePending = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var res, result, data_1, err_4;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setPendingAnalysis(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = { analyzing: true, error: null, formData: null }, _a)));
                    });
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, fetch('/api/tarnow-analyze-video', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ videoUrl: item.videoUrl }),
                        })];
                case 2:
                    res = _a.sent();
                    return [4 /*yield*/, res.json()];
                case 3:
                    result = _a.sent();
                    if (!res.ok || result.error)
                        throw new Error(result.error || 'Błąd analizy AI');
                    data_1 = result.data;
                    setPendingAnalysis(function (prev) {
                        var _a;
                        var _b;
                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = {
                            analyzing: false,
                            error: null,
                            formData: {
                                teczkaOpis: data_1.teczkaOpis || 'Teczka akt osobowych',
                                pracownik: data_1.pracownik || item.pracownik || '',
                                dataOd: data_1.dataOd || '',
                                dataDo: data_1.dataDo || '',
                                dokumenty: ((_b = data_1.dokumenty) === null || _b === void 0 ? void 0 : _b.length) > 0
                                    ? data_1.dokumenty
                                    : [{ nazwa: 'Dokumentacja osobowa', ilosc: 1, uwagi: '' }],
                                uwagi: data_1.uwagi || '',
                            },
                        }, _a)));
                    });
                    return [3 /*break*/, 5];
                case 4:
                    err_4 = _a.sent();
                    setPendingAnalysis(function (prev) {
                        var _a;
                        return (__assign(__assign({}, prev), (_a = {}, _a[item.id] = {
                            analyzing: false,
                            error: err_4 instanceof Error ? err_4.message : 'Nieznany błąd',
                            formData: null,
                        }, _a)));
                    });
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    var updatePendingFormData = function (id, updater) {
        setPendingAnalysis(function (prev) {
            var _a;
            var cur = prev[id];
            if (!(cur === null || cur === void 0 ? void 0 : cur.formData))
                return prev;
            return __assign(__assign({}, prev), (_a = {}, _a[id] = __assign(__assign({}, cur), { formData: updater(cur.formData) }), _a));
        });
    };
    var savePendingAsGotowe = function (item) { return __awaiter(_this, void 0, void 0, function () {
        var state, userFullName, err_5;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    state = pendingAnalysis[item.id];
                    if (!(state === null || state === void 0 ? void 0 : state.formData))
                        return [2 /*return*/];
                    setSavingPendingId(item.id);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    userFullName = user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() : 'Biuro';
                    return [4 /*yield*/, (0, firestore_1.updateDoc)((0, firestore_1.doc)(config_1.db, 'tarnow_archive', item.id), {
                            pracownik: state.formData.pracownik.trim() || 'Bez nazwiska',
                            teczkaOpis: state.formData.teczkaOpis.trim() || 'Teczka akt osobowych',
                            dataOd: state.formData.dataOd || '',
                            dataDo: state.formData.dataDo || '',
                            dokumenty: state.formData.dokumenty.filter(function (d) { return d.nazwa.trim().length > 0; }),
                            uwagi: state.formData.uwagi || '',
                            dataWypelnienia: new Date().toISOString().split('T')[0],
                            analyzedBy: userFullName,
                            analyzedAt: new Date().toISOString(),
                            status: 'GOTOWE',
                        })];
                case 2:
                    _a.sent();
                    // Wyczyść stan analizy
                    setPendingAnalysis(function (prev) {
                        var next = __assign({}, prev);
                        delete next[item.id];
                        return next;
                    });
                    return [3 /*break*/, 5];
                case 3:
                    err_5 = _a.sent();
                    alert('Błąd zapisu: ' + (err_5 instanceof Error ? err_5.message : String(err_5)));
                    return [3 /*break*/, 5];
                case 4:
                    setSavingPendingId(null);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    /* ══ Zakładka 'new': wgraj z PC ══ */
    var handleVideoSelected = (0, react_1.useCallback)(function (file) {
        setVideoFile(file);
        setUploadError(null);
        setVideoPreviewUrl(URL.createObjectURL(file));
        setFormData(null);
    }, []);
    var analyzeVideo = function () { return __awaiter(_this, void 0, void 0, function () {
        var localUrl, frames_1, body, _a, response, result, err_6;
        var _b;
        var _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    if (!videoFile)
                        return [2 /*return*/];
                    setAnalyzing(true);
                    setUploadError(null);
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 8, 9, 10]);
                    localUrl = videoPreviewUrl;
                    return [4 /*yield*/, extractFrames(localUrl, 40).catch(function () { return []; })];
                case 2:
                    frames_1 = _d.sent();
                    if (!(frames_1.length > 0)) return [3 /*break*/, 3];
                    _a = { frames: frames_1 };
                    return [3 /*break*/, 5];
                case 3:
                    _b = {};
                    return [4 /*yield*/, new Promise(function (res, rej) {
                            var r = new FileReader();
                            r.onload = function () { return res(r.result.split(',')[1]); };
                            r.onerror = rej;
                            r.readAsDataURL(videoFile);
                        })];
                case 4:
                    _a = (_b.videoBase64 = _d.sent(),
                        _b.mimeType = videoFile.type || 'video/mp4',
                        _b);
                    _d.label = 5;
                case 5:
                    body = _a;
                    return [4 /*yield*/, fetch('/api/tarnow-analyze-video', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(body),
                        })];
                case 6:
                    response = _d.sent();
                    return [4 /*yield*/, response.json()];
                case 7:
                    result = _d.sent();
                    if (!response.ok || result.error)
                        throw new Error(result.error || 'Błąd analizy');
                    setFormData({
                        teczkaOpis: result.data.teczkaOpis || 'Teczka akt osobowych',
                        pracownik: result.data.pracownik || '',
                        dataOd: result.data.dataOd || '',
                        dataDo: result.data.dataDo || '',
                        dokumenty: ((_c = result.data.dokumenty) === null || _c === void 0 ? void 0 : _c.length) > 0
                            ? result.data.dokumenty
                            : [{ nazwa: 'Dokumentacja osobowa', ilosc: 1, uwagi: '' }],
                        uwagi: result.data.uwagi || '',
                    });
                    return [3 /*break*/, 10];
                case 8:
                    err_6 = _d.sent();
                    setUploadError(err_6 instanceof Error ? err_6.message : 'Nieznany błąd');
                    return [3 /*break*/, 10];
                case 9:
                    setAnalyzing(false);
                    return [7 /*endfinally*/];
                case 10: return [2 /*return*/];
            }
        });
    }); };
    var handleSaveNewFromPc = function () { return __awaiter(_this, void 0, void 0, function () {
        var userFullName, err_7;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!formData)
                        return [2 /*return*/];
                    setSavingNew(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    userFullName = user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() : 'Biuro';
                    return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, 'tarnow_archive'), {
                            pracownik: formData.pracownik.trim() || 'Bez nazwiska',
                            teczkaOpis: formData.teczkaOpis.trim() || 'Teczka akt osobowych',
                            dataOd: formData.dataOd || '',
                            dataDo: formData.dataDo || '',
                            dokumenty: formData.dokumenty.filter(function (d) { return d.nazwa.trim().length > 0; }),
                            uwagi: formData.uwagi || '',
                            dataWypelnienia: dataWypelnienia,
                            createdBy: userFullName,
                            createdAt: new Date().toISOString(),
                            status: 'GOTOWE',
                        })];
                case 2:
                    _a.sent();
                    setFormData(null);
                    setVideoFile(null);
                    setVideoPreviewUrl(null);
                    setActiveTab('list');
                    return [3 /*break*/, 5];
                case 3:
                    err_7 = _a.sent();
                    alert('Błąd zapisu: ' + (err_7 instanceof Error ? err_7.message : String(err_7)));
                    return [3 /*break*/, 5];
                case 4:
                    setSavingNew(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    /* ── Filtrowanie ── */
    var filteredTeczki = teczki.filter(function (t) {
        var q = searchQuery.toLowerCase();
        return (t.pracownik.toLowerCase().includes(q) ||
            t.teczkaOpis.toLowerCase().includes(q) ||
            t.dataOd.includes(q) ||
            t.dataDo.includes(q) ||
            (t.createdBy && t.createdBy.toLowerCase().includes(q)));
    });
    /* ════════════════════════════════════════
       RENDER
    ════════════════════════════════════════ */
    return (<div className="p-8 max-w-7xl mx-auto font-sans">

            {/* ── Header ── */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                        <span>🗂️</span> Archiwum Tarnów
                    </h1>
                    <p className="text-slate-500 text-sm mt-1">
                        PSS SPOŁEM Tarnów — cyfryzacja i generowanie wykazów dokumentów akt osobowych
                    </p>
                </div>

                {/* Zakładki */}
                <div className="flex items-center gap-2 bg-slate-200/80 p-1.5 rounded-2xl flex-wrap">
                    <button onClick={function () { return setActiveTab('list'); }} className={"px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-2 ".concat(activeTab === 'list'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900')}>
                        <span>📁</span>
                        <span>Zapisane teczki ({teczki.length})</span>
                    </button>

                    <button onClick={function () { return setActiveTab('pending'); }} className={"px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-2 ".concat(activeTab === 'pending'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900')}>
                        <span>⏳</span>
                        <span>Do przetworzenia</span>
                        {pendingTeczki.length > 0 && (<span className="bg-orange-500 text-white text-[10px] font-black rounded-full px-1.5 py-0.5 leading-none">
                                {pendingTeczki.length}
                            </span>)}
                    </button>

                    <button onClick={function () { return setActiveTab('new'); }} className={"px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-2 ".concat(activeTab === 'new'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900')}>
                        <span>➕</span>
                        <span>Wgraj z PC</span>
                    </button>
                </div>
            </div>

            {/* ══════════════════════════════════════
            ZAKŁADKA 1: ZAPISANE TECZKI (GOTOWE)
        ══════════════════════════════════════ */}
            {activeTab === 'list' && (<div className="space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="relative w-full sm:w-96">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
                            <input type="text" value={searchQuery} onChange={function (e) { return setSearchQuery(e.target.value); }} placeholder="Szukaj po nazwisku, dacie..." className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                        </div>
                        <div className="text-xs text-slate-500">
                            Teczki nagrane telefonem pojawiają się w zakładce <b>Do przetworzenia</b>.
                        </div>
                    </div>

                    {loadingTeczki && (<div className="text-center py-20 text-slate-400">
                            <div className="inline-block animate-spin text-3xl mb-2">⏳</div>
                            <p className="text-sm">Ładowanie archiwum...</p>
                        </div>)}

                    {!loadingTeczki && filteredTeczki.length === 0 && (<div className="bg-white rounded-3xl border border-dashed border-slate-300 p-16 text-center">
                            <div className="text-5xl mb-3">📂</div>
                            <h3 className="text-lg font-bold text-slate-700">Brak zapisanych teczek</h3>
                            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
                                Nagraj teczkę telefonem (<b>PESAM PLAC → Nagraj Teczkę</b>), a następnie przejdź do zakładki
                                {' '}<b>Do przetworzenia</b> i kliknij &ldquo;Analizuj z AI&rdquo;.
                            </p>
                        </div>)}

                    <div className="grid grid-cols-1 gap-4">
                        {filteredTeczki.map(function (item) { return (<div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-blue-400/80 transition flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                <div className="space-y-2 flex-1">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <h3 className="text-xl font-black text-slate-900 tracking-tight">{item.pracownik}</h3>
                                        {(item.dataOd || item.dataDo) && (<span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                                Lata: {item.dataOd || '?'} – {item.dataDo || '?'}
                                            </span>)}
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            ✓ GOTOWE
                                        </span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                                            {item.dokumenty.length} poz.
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 font-medium">📁 {item.teczkaOpis}</p>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {item.dokumenty.slice(0, 6).map(function (dok, idx) { return (<span key={idx} className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 text-slate-600">
                                                {dok.nazwa} {dok.ilosc > 1 ? "(".concat(dok.ilosc, " szt.)") : ''}
                                            </span>); })}
                                        {item.dokumenty.length > 6 && (<span className="text-[11px] text-slate-400 self-center">+{item.dokumenty.length - 6} więcej</span>)}
                                    </div>
                                    <div className="text-[11px] text-slate-400 pt-1">
                                        Dodano: {item.createdAt ? new Date(item.createdAt).toLocaleString('pl-PL') : '—'}
                                        {item.createdBy && " przez: ".concat(item.createdBy)}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                    <button onClick={function () { return setEditingTeczka(item); }} className="px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 transition">
                                        ✏️ Edytuj
                                    </button>
                                    <button onClick={function () { return printOswiadczeniePdf(item); }} className="px-4 py-2.5 rounded-xl text-xs font-black transition shadow-sm bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5" title="Drukuj oświadczenie lub zapisz jako PDF">
                                        <span>🖨️</span>
                                        <span>Drukuj / PDF</span>
                                    </button>
                                    <button onClick={function () { return downloadDocxForTeczka(item); }} disabled={downloadingId === item.id} className={"px-4 py-2.5 rounded-xl text-xs font-black transition shadow-sm flex items-center gap-1.5 ".concat(downloadingId === item.id
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white')} title="Pobierz edytowalny plik Word">
                                        {downloadingId === item.id ? 'Pobieranie...' : <><span>📥</span><span>Word (.docx)</span></>}
                                    </button>
                                    <button onClick={function () { return handleDeleteTeczka(item.id, item.pracownik); }} className="p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition" title="Usuń">
                                        🗑️
                                    </button>
                                </div>
                            </div>); })}
                    </div>
                </div>)}

            {/* ══════════════════════════════════════
            ZAKŁADKA 2: DO PRZETWORZENIA
        ══════════════════════════════════════ */}
            {activeTab === 'pending' && (<div className="space-y-6">
                    <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-start gap-3">
                        <span className="text-2xl">📱</span>
                        <div>
                            <p className="text-sm font-bold text-orange-800">Teczki nagrane telefonem</p>
                            <p className="text-xs text-orange-700 mt-0.5">
                                Poniżej znajdują się nagrania wideo przesłane z telefonu. Kliknij <b>Analizuj z AI</b> —
                                system wyciągnie klatki z wideo, rozpozna typy dokumentów i wypełni wykaz. Sprawdź wynik i zapisz.
                            </p>
                        </div>
                    </div>

                    {loadingPending && (<div className="text-center py-20 text-slate-400">
                            <div className="inline-block animate-spin text-3xl mb-2">⏳</div>
                            <p className="text-sm">Ładowanie nagrań...</p>
                        </div>)}

                    {!loadingPending && pendingTeczki.length === 0 && (<div className="bg-white rounded-3xl border border-dashed border-slate-300 p-16 text-center">
                            <div className="text-5xl mb-3">✅</div>
                            <h3 className="text-lg font-bold text-slate-700">Brak nagrań do przetworzenia</h3>
                            <p className="text-sm text-slate-400 mt-1">
                                Nagraj teczkę telefonem w <b>PESAM PLAC → Nagraj Teczkę</b>, a pojawi się tutaj.
                            </p>
                        </div>)}

                    <div className="space-y-6">
                        {pendingTeczki.map(function (item) {
                var _a, _b;
                var state = pendingAnalysis[item.id];
                var isAnalyzing = (state === null || state === void 0 ? void 0 : state.analyzing) === true;
                var analysisError = (_a = state === null || state === void 0 ? void 0 : state.error) !== null && _a !== void 0 ? _a : null;
                var analysisForm = (_b = state === null || state === void 0 ? void 0 : state.formData) !== null && _b !== void 0 ? _b : null;
                return (<div key={item.id} className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                                    {/* Nagłówek karty */}
                                    <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-orange-500 font-black text-sm">⏳ DO PRZETWORZENIA</span>
                                                {item.pracownik && (<span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                                                        {item.pracownik}
                                                    </span>)}
                                                {item.videoSizeMb && (<span className="text-xs text-slate-400">{item.videoSizeMb} MB</span>)}
                                            </div>
                                            <div className="text-[11px] text-slate-400 mt-1">
                                                Nagrano: {item.createdAt ? new Date(item.createdAt).toLocaleString('pl-PL') : '—'}
                                                {item.createdBy && " przez: ".concat(item.createdBy)}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {!analysisForm && (<button onClick={function () { return analyzePending(item); }} disabled={isAnalyzing} className={"px-5 py-3 rounded-2xl text-sm font-black transition flex items-center gap-2 ".concat(isAnalyzing
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-200')}>
                                                    {isAnalyzing ? (<><span className="animate-spin">⏳</span><span>Analizuję...</span></>) : (<><span>🤖</span><span>Analizuj z AI</span></>)}
                                                </button>)}
                                            <button onClick={function () { return handleDeleteTeczka(item.id, item.pracownik || 'tę teczkę'); }} className="p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition text-sm" title="Usuń">
                                                🗑️
                                            </button>
                                        </div>
                                    </div>

                                    {/* Podgląd wideo */}
                                    {item.videoUrl && !analysisForm && (<div className="px-5 py-4">
                                            <p className="text-xs font-bold text-slate-500 uppercase mb-2">Podgląd nagrania</p>
                                            <video src={item.videoUrl} controls className="w-full max-w-lg rounded-2xl bg-black" style={{ maxHeight: '240px' }}/>
                                            {isAnalyzing && (<div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-700">
                                                    <span className="animate-spin inline-block mr-2">⏳</span>
                                                    Wyciągam klatki z wideo i analizuję dokumenty... To może potrwać 15–60 sekund.
                                                </div>)}
                                        </div>)}

                                    {/* Błąd analizy */}
                                    {analysisError && (<div className="mx-5 mb-4 p-4 bg-red-50 border border-red-200 rounded-2xl">
                                            <p className="text-sm font-bold text-red-700 mb-1">⚠️ Błąd analizy</p>
                                            <p className="text-xs text-red-600">{analysisError}</p>
                                            <button onClick={function () { return analyzePending(item); }} className="mt-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold">
                                                Spróbuj ponownie
                                            </button>
                                        </div>)}

                                    {/* Formularz po analizie */}
                                    {analysisForm && (<div className="p-5 space-y-5">
                                            <div className="flex items-center gap-2">
                                                <span className="text-emerald-600 font-black">✅ AI rozpoznało dokumenty</span>
                                                <span className="text-xs text-slate-400">— sprawdź i popraw jeśli trzeba</span>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pracownik</label>
                                                    <input type="text" value={analysisForm.pracownik} onChange={function (e) { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { pracownik: e.target.value })); }); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Nazwisko pracownika"/>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Opis teczki</label>
                                                    <input type="text" value={analysisForm.teczkaOpis} onChange={function (e) { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { teczkaOpis: e.target.value })); }); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data od</label>
                                                    <input type="text" value={analysisForm.dataOd} onChange={function (e) { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { dataOd: e.target.value })); }); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="np. 1985"/>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data do</label>
                                                    <input type="text" value={analysisForm.dataDo} onChange={function (e) { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { dataDo: e.target.value })); }); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="np. 2010"/>
                                                </div>
                                            </div>

                                            {/* Lista dokumentów */}
                                            <div>
                                                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
                                                    Dokumenty w teczce ({analysisForm.dokumenty.length} poz.)
                                                </label>
                                                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                                                    <table className="w-full text-xs">
                                                        <thead className="bg-slate-50 border-b border-slate-200">
                                                            <tr>
                                                                <th className="text-left px-3 py-2 text-slate-500 font-bold w-8">Lp.</th>
                                                                <th className="text-left px-3 py-2 text-slate-500 font-bold">Nazwa dokumentu</th>
                                                                <th className="text-left px-3 py-2 text-slate-500 font-bold w-16">Ilość</th>
                                                                <th className="w-8"></th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {analysisForm.dokumenty.map(function (dok, idx) { return (<tr key={idx} className="hover:bg-slate-50">
                                                                    <td className="px-3 py-2 text-slate-400">{idx + 1}.</td>
                                                                    <td className="px-3 py-2">
                                                                        <input type="text" value={dok.nazwa} onChange={function (e) { return updatePendingFormData(item.id, function (f) {
                                var d = __spreadArray([], f.dokumenty, true);
                                d[idx] = __assign(__assign({}, d[idx]), { nazwa: e.target.value });
                                return __assign(__assign({}, f), { dokumenty: d });
                            }); }} className="w-full border-0 bg-transparent focus:outline-none font-medium"/>
                                                                    </td>
                                                                    <td className="px-3 py-2">
                                                                        <input type="number" min="1" value={dok.ilosc} onChange={function (e) { return updatePendingFormData(item.id, function (f) {
                                var d = __spreadArray([], f.dokumenty, true);
                                d[idx] = __assign(__assign({}, d[idx]), { ilosc: parseInt(e.target.value) || 1 });
                                return __assign(__assign({}, f), { dokumenty: d });
                            }); }} className="w-14 border border-slate-200 rounded-lg px-2 py-1 text-center focus:outline-none"/>
                                                                    </td>
                                                                    <td className="px-2 py-2">
                                                                        <button onClick={function () { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { dokumenty: f.dokumenty.filter(function (_, i) { return i !== idx; }) })); }); }} className="text-slate-300 hover:text-red-500 font-bold">✕</button>
                                                                    </td>
                                                                </tr>); })}
                                                        </tbody>
                                                    </table>
                                                    <div className="p-2 border-t border-slate-100">
                                                        <button onClick={function () { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { dokumenty: __spreadArray(__spreadArray([], f.dokumenty, true), [{ nazwa: '', ilosc: 1, uwagi: '' }], false) })); }); }} className="w-full py-2 text-xs text-slate-500 hover:text-slate-700 border border-dashed border-slate-300 rounded-xl hover:border-slate-400 transition">
                                                            + Dodaj pozycję
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Uwagi</label>
                                                <textarea value={analysisForm.uwagi} onChange={function (e) { return updatePendingFormData(item.id, function (f) { return (__assign(__assign({}, f), { uwagi: e.target.value })); }); }} rows={2} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                                            </div>

                                            <div className="flex items-center gap-3 pt-2">
                                                <button onClick={function () { return savePendingAsGotowe(item); }} disabled={savingPendingId === item.id} className={"flex-1 py-4 rounded-2xl font-black text-sm transition shadow-lg flex items-center justify-center gap-2 ".concat(savingPendingId === item.id
                            ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-200')}>
                                                    {savingPendingId === item.id
                            ? '⏳ Zapisywanie...'
                            : '💾 Zapisz i przenieś do Archiwum'}
                                                </button>
                                                <button onClick={function () { return analyzePending(item); }} className="px-4 py-4 rounded-2xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-600 transition" title="Analizuj ponownie">
                                                    🔄 Analizuj ponownie
                                                </button>
                                            </div>
                                        </div>)}
                                </div>);
            })}
                    </div>
                </div>)}

            {/* ══════════════════════════════════════
            ZAKŁADKA 3: WGRAJ Z PC
        ══════════════════════════════════════ */}
            {activeTab === 'new' && (<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h2 className="text-lg font-bold text-slate-800">📹 Wgraj wideo z komputera</h2>

                        <input ref={captureInputRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={function (e) { var _a; var f = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]; if (f)
            handleVideoSelected(f); }}/>
                        <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={function (e) { var _a; var f = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]; if (f)
            handleVideoSelected(f); }}/>

                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={function () { var _a; return (_a = captureInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="p-4 border-2 border-dashed border-blue-300 rounded-2xl hover:bg-blue-50 transition text-center">
                                <span className="text-2xl block mb-1">📹</span>
                                <span className="text-xs font-bold text-blue-700">Kamera laptopa</span>
                            </button>
                            <button onClick={function () { var _a; return (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="p-4 border-2 border-dashed border-slate-300 rounded-2xl hover:bg-slate-50 transition text-center">
                                <span className="text-2xl block mb-1">📂</span>
                                <span className="text-xs font-bold text-slate-700">Wybierz plik</span>
                            </button>
                        </div>

                        {videoPreviewUrl && (<div className="rounded-2xl overflow-hidden bg-black aspect-video">
                                <video src={videoPreviewUrl} controls className="w-full h-full object-contain"/>
                            </div>)}

                        {uploadError && (<div className="p-3 bg-red-50 text-red-700 rounded-xl text-xs">⚠️ {uploadError}</div>)}

                        <button onClick={analyzeVideo} disabled={!videoFile || analyzing} className={"w-full py-4 rounded-2xl font-black text-sm transition flex items-center justify-center gap-2 ".concat(!videoFile || analyzing
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-200')}>
                            {analyzing ? <><span className="animate-spin">⏳</span><span>AI analizuje...</span></> : '🤖 Analizuj z AI'}
                        </button>
                    </div>

                    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
                        <h2 className="text-lg font-bold text-slate-800 mb-4">📋 Dane teczki</h2>
                        {!formData ? (<div className="flex flex-col items-center justify-center h-64 text-slate-400 text-center">
                                <span className="text-5xl mb-2">📋</span>
                                <p className="text-sm">Wgraj wideo i kliknij &ldquo;Analizuj z AI&rdquo;</p>
                            </div>) : (<div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pracownik</label>
                                    <input type="text" value={formData.pracownik} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { pracownik: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Opis teczki</label>
                                    <input type="text" value={formData.teczkaOpis} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { teczkaOpis: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data od</label>
                                        <input type="text" value={formData.dataOd} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { dataOd: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data do</label>
                                        <input type="text" value={formData.dataDo} onChange={function (e) { return setFormData(__assign(__assign({}, formData), { dataDo: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                        Dokumenty ({formData.dokumenty.length})
                                    </label>
                                    <div className="max-h-48 overflow-y-auto space-y-2 border border-slate-200 rounded-xl p-2">
                                        {formData.dokumenty.map(function (dok, idx) { return (<div key={idx} className="flex gap-2 items-center">
                                                <span className="text-xs text-slate-400 w-5">{idx + 1}.</span>
                                                <input type="text" value={dok.nazwa} onChange={function (e) { var d = __spreadArray([], formData.dokumenty, true); d[idx].nazwa = e.target.value; setFormData(__assign(__assign({}, formData), { dokumenty: d })); }} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-xs"/>
                                                <input type="number" min="1" value={dok.ilosc} onChange={function (e) { var d = __spreadArray([], formData.dokumenty, true); d[idx].ilosc = parseInt(e.target.value) || 1; setFormData(__assign(__assign({}, formData), { dokumenty: d })); }} className="w-14 border border-slate-200 rounded-lg px-2 py-1 text-xs text-center"/>
                                            </div>); })}
                                    </div>
                                </div>
                                <button onClick={handleSaveNewFromPc} disabled={savingNew} className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm transition shadow-lg shadow-emerald-200">
                                    {savingNew ? '⏳ Zapisywanie...' : '💾 Zapisz teczkę w Archiwum'}
                                </button>
                            </div>)}
                    </div>
                </div>)}

            {/* ══ MODAL EDYCJI ══ */}
            {editingTeczka && (<div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h3 className="text-lg font-black text-slate-800">✏️ Edycja Teczki</h3>
                            <button onClick={function () { return setEditingTeczka(null); }} className="text-slate-400 hover:text-slate-600 font-bold text-lg">✕</button>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pracownik</label>
                            <input type="text" value={editingTeczka.pracownik} onChange={function (e) { return setEditingTeczka(__assign(__assign({}, editingTeczka), { pracownik: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"/>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Opis teczki</label>
                            <input type="text" value={editingTeczka.teczkaOpis} onChange={function (e) { return setEditingTeczka(__assign(__assign({}, editingTeczka), { teczkaOpis: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data od</label>
                                <input type="text" value={editingTeczka.dataOd} onChange={function (e) { return setEditingTeczka(__assign(__assign({}, editingTeczka), { dataOd: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data do</label>
                                <input type="text" value={editingTeczka.dataDo} onChange={function (e) { return setEditingTeczka(__assign(__assign({}, editingTeczka), { dataDo: e.target.value })); }} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"/>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                Dokumenty ({editingTeczka.dokumenty.length})
                            </label>
                            <div className="space-y-2 max-h-56 overflow-y-auto border border-slate-200 rounded-2xl p-3">
                                {editingTeczka.dokumenty.map(function (dok, idx) { return (<div key={idx} className="flex gap-2 items-center">
                                        <span className="text-xs text-slate-400 w-5">{idx + 1}.</span>
                                        <input type="text" value={dok.nazwa} onChange={function (e) { var d = __spreadArray([], editingTeczka.dokumenty, true); d[idx].nazwa = e.target.value; setEditingTeczka(__assign(__assign({}, editingTeczka), { dokumenty: d })); }} className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium"/>
                                        <input type="number" min="1" value={dok.ilosc} onChange={function (e) { var d = __spreadArray([], editingTeczka.dokumenty, true); d[idx].ilosc = parseInt(e.target.value) || 1; setEditingTeczka(__assign(__assign({}, editingTeczka), { dokumenty: d })); }} className="w-16 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-center"/>
                                        <button onClick={function () { var d = editingTeczka.dokumenty.filter(function (_, i) { return i !== idx; }); setEditingTeczka(__assign(__assign({}, editingTeczka), { dokumenty: d })); }} className="text-red-400 hover:text-red-600 px-1 text-sm font-bold">✕</button>
                                    </div>); })}
                                <button onClick={function () { return setEditingTeczka(__assign(__assign({}, editingTeczka), { dokumenty: __spreadArray(__spreadArray([], editingTeczka.dokumenty, true), [{ nazwa: '', ilosc: 1, uwagi: '' }], false) })); }} className="w-full py-1.5 border border-dashed border-slate-300 text-xs text-slate-500 rounded-lg hover:border-slate-400">
                                    + Dodaj pozycję
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Uwagi</label>
                            <textarea value={editingTeczka.uwagi} onChange={function (e) { return setEditingTeczka(__assign(__assign({}, editingTeczka), { uwagi: e.target.value })); }} rows={2} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"/>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                            <button onClick={function () { return setEditingTeczka(null); }} className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50">
                                Anuluj
                            </button>
                            <button onClick={handleSaveEdit} disabled={savingEdit} className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-md">
                                {savingEdit ? 'Zapisywanie...' : 'Zapisz zmiany'}
                            </button>
                        </div>
                    </div>
                </div>)}
        </div>);
}
