'use client';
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
exports.default = TarnowMobilePage;
// src/app/plac/tarnow/page.tsx
// TELEFON: Nagrywa i kompresuje teczke, wysyla na serwer (bez AI - to robi komputer)
var react_1 = require("react");
var link_1 = require("next/link");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
function TarnowMobilePage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)('idle'), step = _a[0], setStep = _a[1];
    var _b = (0, react_1.useState)(null), error = _b[0], setError = _b[1];
    var _c = (0, react_1.useState)(0), recordingTime = _c[0], setRecordingTime = _c[1];
    var _d = (0, react_1.useState)(null), previewUrl = _d[0], setPreviewUrl = _d[1];
    var _e = (0, react_1.useState)('0'), fileSizeMb = _e[0], setFileSizeMb = _e[1];
    var _f = (0, react_1.useState)(0), uploadProgress = _f[0], setUploadProgress = _f[1];
    var _g = (0, react_1.useState)(''), pracownikLabel = _g[0], setPracownikLabel = _g[1];
    var videoRef = (0, react_1.useRef)(null);
    var mediaRecorderRef = (0, react_1.useRef)(null);
    var streamRef = (0, react_1.useRef)(null);
    var chunksRef = (0, react_1.useRef)([]);
    var recordedBlobRef = (0, react_1.useRef)(null);
    var timerRef = (0, react_1.useRef)(null);
    var cameraInputRef = (0, react_1.useRef)(null);
    var galleryInputRef = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(function () {
        return function () {
            if (timerRef.current)
                clearInterval(timerRef.current);
            if (streamRef.current)
                streamRef.current.getTracks().forEach(function (t) { return t.stop(); });
            if (previewUrl)
                URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);
    // Kamera live w przeglądarce
    var startLiveCamera = (0, react_1.useCallback)(function () { return __awaiter(_this, void 0, void 0, function () {
        var stream, mimeTypes, supportedMime_1, recorder, err_1, msg;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    setError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    if (streamRef.current)
                        streamRef.current.getTracks().forEach(function (t) { return t.stop(); });
                    return [4 /*yield*/, navigator.mediaDevices.getUserMedia({
                            video: {
                                facingMode: { ideal: 'environment' },
                                width: { ideal: 480, max: 640 },
                                height: { ideal: 360, max: 480 },
                                frameRate: { ideal: 10, max: 12 }, // bardzo niska klatka = mały plik
                            },
                            audio: false,
                        })];
                case 2:
                    stream = _a.sent();
                    streamRef.current = stream;
                    chunksRef.current = [];
                    setRecordingTime(0);
                    setStep('recording');
                    mimeTypes = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'];
                    supportedMime_1 = mimeTypes.find(function (m) { return MediaRecorder.isTypeSupported(m); }) || '';
                    recorder = new MediaRecorder(stream, {
                        mimeType: supportedMime_1 || undefined,
                        videoBitsPerSecond: 200000, // 200kbps — bardzo mały plik
                    });
                    recorder.ondataavailable = function (e) {
                        if (e.data && e.data.size > 0)
                            chunksRef.current.push(e.data);
                    };
                    recorder.onstop = function () {
                        var blob = new Blob(chunksRef.current, { type: supportedMime_1 || 'video/mp4' });
                        recordedBlobRef.current = blob;
                        setFileSizeMb((blob.size / (1024 * 1024)).toFixed(1));
                        var url = URL.createObjectURL(blob);
                        setPreviewUrl(url);
                        setStep('preview');
                    };
                    recorder.start(500);
                    mediaRecorderRef.current = recorder;
                    timerRef.current = setInterval(function () {
                        setRecordingTime(function (t) {
                            if (t >= 300) { // max 5 minut
                                stopLiveRecording();
                                return t;
                            }
                            return t + 1;
                        });
                    }, 1000);
                    return [3 /*break*/, 4];
                case 3:
                    err_1 = _a.sent();
                    msg = err_1 instanceof Error ? err_1.message : String(err_1);
                    setError("Brak dost\u0119pu do kamery: ".concat(msg, ". U\u017Cyj przycisku \"Nagraj aparatem telefonu\"."));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); }, []);
    (0, react_1.useEffect)(function () {
        if (step === 'recording' && videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.play().catch(function () { });
        }
    }, [step]);
    var stopLiveRecording = (0, react_1.useCallback)(function () {
        var _a;
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        if (((_a = mediaRecorderRef.current) === null || _a === void 0 ? void 0 : _a.state) === 'recording')
            mediaRecorderRef.current.stop();
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(function (t) { return t.stop(); });
            streamRef.current = null;
        }
    }, []);
    var handleFileSelected = function (file) {
        setError(null);
        recordedBlobRef.current = file;
        setFileSizeMb((file.size / (1024 * 1024)).toFixed(1));
        var url = URL.createObjectURL(file);
        setPreviewUrl(url);
        setStep('preview');
    };
    // Upload do Firebase Storage + zapis do Firestore
    var uploadVideo = function () { return __awaiter(_this, void 0, void 0, function () {
        var blob_1, ext, timestamp, uid, userFullName_1, path_1, fileRef_1, err_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!recordedBlobRef.current)
                        return [2 /*return*/];
                    setStep('uploading');
                    setUploadProgress(0);
                    setError(null);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    blob_1 = recordedBlobRef.current;
                    ext = blob_1.type.includes('mp4') ? 'mp4' : 'webm';
                    timestamp = Date.now();
                    uid = (user === null || user === void 0 ? void 0 : user.uid) || 'anon';
                    userFullName_1 = user ? "".concat(user.firstName || '', " ").concat(user.lastName || '').trim() : 'Pracownik';
                    path_1 = "tarnow_archive/".concat(uid, "_").concat(timestamp, ".").concat(ext);
                    fileRef_1 = (0, storage_1.ref)(config_1.storage, path_1);
                    return [4 /*yield*/, new Promise(function (resolve, reject) {
                            var uploadTask = (0, storage_1.uploadBytesResumable)(fileRef_1, blob_1, {
                                contentType: blob_1.type || 'video/mp4',
                            });
                            uploadTask.on('state_changed', function (snapshot) {
                                var pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                                setUploadProgress(pct);
                            }, function (err) { return reject(err); }, function () { return __awaiter(_this, void 0, void 0, function () {
                                var downloadUrl, e_1;
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0:
                                            _a.trys.push([0, 3, , 4]);
                                            return [4 /*yield*/, (0, storage_1.getDownloadURL)(uploadTask.snapshot.ref)];
                                        case 1:
                                            downloadUrl = _a.sent();
                                            // Zapis do Firestore ze statusem DO_PRZETWORZENIA
                                            return [4 /*yield*/, (0, firestore_1.addDoc)((0, firestore_1.collection)(config_1.db, 'tarnow_archive'), {
                                                    pracownik: pracownikLabel.trim() || '',
                                                    teczkaOpis: 'Teczka akt osobowych',
                                                    dataOd: '',
                                                    dataDo: '',
                                                    dokumenty: [],
                                                    uwagi: '',
                                                    dataWypelnienia: new Date().toISOString().split('T')[0],
                                                    videoUrl: downloadUrl,
                                                    videoPath: path_1,
                                                    videoSizeMb: parseFloat((blob_1.size / (1024 * 1024)).toFixed(1)),
                                                    createdBy: userFullName_1,
                                                    createdAt: new Date().toISOString(),
                                                    status: 'DO_PRZETWORZENIA',
                                                })];
                                        case 2:
                                            // Zapis do Firestore ze statusem DO_PRZETWORZENIA
                                            _a.sent();
                                            resolve();
                                            return [3 /*break*/, 4];
                                        case 3:
                                            e_1 = _a.sent();
                                            reject(e_1);
                                            return [3 /*break*/, 4];
                                        case 4: return [2 /*return*/];
                                    }
                                });
                            }); });
                        })];
                case 2:
                    _a.sent();
                    setStep('done');
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    console.error('Błąd uploadu:', err_2);
                    setError(err_2 instanceof Error ? err_2.message : 'Błąd wysyłania nagrania');
                    setStep('error');
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var reset = function () {
        if (streamRef.current)
            streamRef.current.getTracks().forEach(function (t) { return t.stop(); });
        if (timerRef.current)
            clearInterval(timerRef.current);
        if (previewUrl)
            URL.revokeObjectURL(previewUrl);
        recordedBlobRef.current = null;
        chunksRef.current = [];
        setRecordingTime(0);
        setPreviewUrl(null);
        setUploadProgress(0);
        setPracownikLabel('');
        setError(null);
        setStep('idle');
    };
    var fmtTime = function (s) {
        return "".concat(String(Math.floor(s / 60)).padStart(2, '0'), ":").concat(String(s % 60).padStart(2, '0'));
    };
    return (<div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none pb-12">
            {/* Header */}
            <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur shadow-xl">
                <div className="max-w-xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <link_1.default href="/plac" className="flex items-center justify-center w-10 h-10 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition active:scale-95">←</link_1.default>
                        <div>
                            <h1 className="text-base font-black text-rose-400 uppercase tracking-wider leading-tight">🗂️ Archiwum Tarnów</h1>
                            <p className="text-[10px] text-slate-400 font-bold">Nagraj teczkę → Analiza w biurze na komputerze</p>
                        </div>
                    </div>
                    {step !== 'idle' && step !== 'done' && (<button onClick={reset} className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300">Od nowa</button>)}
                </div>
            </header>

            <main className="max-w-xl mx-auto w-full p-4 flex-1 space-y-4">
                {error && (<div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300 flex gap-2">
                        <span>⚠️</span><div>{error}</div>
                    </div>)}

                {/* Ukryte inputy */}
                <input ref={cameraInputRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={function (e) { var _a; var f = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]; if (f)
        handleFileSelected(f); e.target.value = ''; }}/>
                <input ref={galleryInputRef} type="file" accept="video/*" className="hidden" onChange={function (e) { var _a; var f = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]; if (f)
        handleFileSelected(f); e.target.value = ''; }}/>

                {/* ════ KROK 1: START ════ */}
                {step === 'idle' && (<div className="space-y-4">
                        <div className="rounded-3xl border border-rose-500/30 bg-gradient-to-br from-rose-500/15 via-slate-900 to-slate-950 p-6 text-center">
                            <div className="text-5xl mb-3">📱</div>
                            <h2 className="text-xl font-black text-white">Nagraj Teczkę</h2>
                            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                                Nagraj filmik z teczką — zostanie wysłany do systemu. <b>AI przetworzy go automatycznie w biurze</b> na komputerze — nie musisz czekać.
                            </p>
                        </div>

                        {/* Opcjonalne oznaczenie pracownika */}
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wide mb-2">Opcjonalnie: Nazwisko pracownika (do oznaczenia)</label>
                            <input type="text" value={pracownikLabel} onChange={function (e) { return setPracownikLabel(e.target.value); }} placeholder="np. Jan Kowalski (możesz dodać później w biurze)" className="w-full bg-slate-900 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50"/>
                        </div>

                        {/* Główny przycisk */}
                        <button onClick={function () { var _a; return (_a = cameraInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="w-full py-6 rounded-3xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] transition text-white font-black text-xl shadow-xl shadow-rose-950/60 flex items-center justify-center gap-3">
                            <span className="text-2xl">📱</span>
                            <span>Nagraj aparatem telefonu</span>
                        </button>
                        <p className="text-center text-[11px] text-slate-400 -mt-2">Zalecane — najlepsza jakość obrazu z autofokusem</p>

                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={startLiveCamera} className="p-4 rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-95 transition text-left">
                                <span className="text-2xl block mb-1.5">🔴</span>
                                <div className="text-xs font-black text-white">Kamera na żywo</div>
                                <div className="text-[10px] text-slate-400">Podgląd w aplikacji</div>
                            </button>
                            <button onClick={function () { var _a; return (_a = galleryInputRef.current) === null || _a === void 0 ? void 0 : _a.click(); }} className="p-4 rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 active:scale-95 transition text-left">
                                <span className="text-2xl block mb-1.5">📂</span>
                                <div className="text-xs font-black text-white">Z galerii</div>
                                <div className="text-[10px] text-slate-400">Gotowe nagranie</div>
                            </button>
                        </div>

                        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 text-xs text-slate-400 space-y-1">
                            <p className="font-bold text-slate-300">💡 Wskazówki nagrywania:</p>
                            <p>• Przekładaj kartki powoli (2–3 sek. na dokument)</p>
                            <p>• Pokaż okładkę z nazwiskiem na początku</p>
                            <p>• Nagranie może trwać 2–3 minuty — zajmie ok. <b>3–5 MB</b></p>
                            <p>• AI przeanalizuje je w biurze, nie musisz czekać</p>
                        </div>
                    </div>)}

                {/* ════ KROK 2: NAGRYWANIE LIVE ════ */}
                {step === 'recording' && (<div className="space-y-4">
                        <div className="relative rounded-3xl overflow-hidden bg-black border-2 border-rose-500 shadow-2xl aspect-video">
                            <video ref={function (el) { videoRef.current = el; if (el && streamRef.current && el.srcObject !== streamRef.current) {
            el.srcObject = streamRef.current;
            el.play().catch(function () { });
        } }} autoPlay playsInline muted className="w-full h-full object-cover"/>
                            <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/80 rounded-full px-3 py-1.5 border border-red-500/40">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping"/>
                                <span className="text-xs font-black text-white">REC {fmtTime(recordingTime)}</span>
                            </div>
                            <div className="absolute top-3 right-3 bg-black/70 rounded-xl px-2.5 py-1 text-[10px] text-slate-300">max 5:00</div>
                        </div>

                        <button onClick={stopLiveRecording} className="w-full py-5 rounded-3xl bg-red-600 hover:bg-red-500 text-white font-black text-xl active:scale-95 transition shadow-xl flex items-center justify-center gap-3">
                            <span className="w-4 h-4 bg-white rounded-sm inline-block"/><span>Zatrzymaj nagranie</span>
                        </button>
                        <p className="text-center text-xs text-slate-400">Powoli przekładaj strony — wystarczy pokazać nagłówek każdego pisma</p>
                    </div>)}

                {/* ════ KROK 3: PODGLĄD I WYŚLIJ ════ */}
                {step === 'preview' && (<div className="space-y-4">
                        <div className="rounded-3xl overflow-hidden bg-black border border-slate-700 shadow-xl aspect-video">
                            {previewUrl && <video src={previewUrl} controls playsInline className="w-full h-full object-contain"/>}
                        </div>

                        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-400">Rozmiar nagrania:</span>
                                <span className="font-black text-white text-sm">{fileSizeMb} MB</span>
                            </div>
                            {parseFloat(fileSizeMb) > 20 && (<div className="text-[11px] text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-xl px-3 py-2">
                                    ⚠️ Duży plik ({fileSizeMb} MB) — wysyłanie może chwilę potrwać przez Wi-Fi
                                </div>)}
                        </div>

                        {/* Opcjonalne oznaczenie */}
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5">Oznaczenie pracownika (opcjonalne)</label>
                            <input type="text" value={pracownikLabel} onChange={function (e) { return setPracownikLabel(e.target.value); }} placeholder="np. Jan Kowalski" className="w-full bg-slate-900 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50"/>
                        </div>

                        <button onClick={uploadVideo} className="w-full py-5 rounded-3xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xl active:scale-95 transition shadow-xl flex items-center justify-center gap-3">
                            <span>☁️</span><span>Wyślij do systemu</span>
                        </button>
                        <p className="text-center text-[11px] text-slate-400 -mt-2">AI przeanalizuje teczkę w biurze — nie musisz czekać na telefonie</p>

                        <button onClick={reset} className="w-full py-3 rounded-2xl border border-slate-700 text-slate-400 text-xs font-bold hover:bg-slate-900 active:scale-95 transition">
                            🔄 Nagraj ponownie
                        </button>
                    </div>)}

                {/* ════ KROK 4: WYSYŁANIE ════ */}
                {step === 'uploading' && (<div className="flex flex-col items-center justify-center py-16 space-y-6 text-center">
                        <div className="relative w-24 h-24">
                            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                                <circle cx="48" cy="48" r="40" fill="none" stroke="#1e293b" strokeWidth="8"/>
                                <circle cx="48" cy="48" r="40" fill="none" stroke="#f43f5e" strokeWidth="8" strokeDasharray={"".concat(2 * Math.PI * 40)} strokeDashoffset={"".concat(2 * Math.PI * 40 * (1 - uploadProgress / 100))} strokeLinecap="round" className="transition-all duration-300"/>
                            </svg>
                            <span className="absolute inset-0 flex items-center justify-center font-black text-white text-lg">{uploadProgress}%</span>
                        </div>
                        <div>
                            <p className="font-black text-white text-lg">Wysyłanie nagrania...</p>
                            <p className="text-xs text-slate-400 mt-1">{fileSizeMb} MB — przez Wi-Fi może potrwać chwilę</p>
                        </div>
                        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 px-6 py-3 text-[11px] text-slate-400 max-w-xs">
                            Nagranie trafia do chmury. Możesz założyć telefon do kieszeni — nie przerywaj połączenia.
                        </div>
                    </div>)}

                {/* ════ KROK 5: GOTOWE ════ */}
                {step === 'done' && (<div className="flex flex-col items-center justify-center py-12 space-y-6 text-center">
                        <div className="text-7xl">✅</div>
                        <div>
                            <h2 className="text-2xl font-black text-white">Teczka wysłana!</h2>
                            <p className="mt-2 text-xs text-slate-300 max-w-xs mx-auto leading-relaxed">
                                Nagranie trafiło do systemu. W biurze na komputerze kliknij <b>"Analizuj z AI"</b> — AI rozpozna dokumenty i przygotuje wykaz do pobrania w Wordzie.
                            </p>
                        </div>

                        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-300 max-w-xs w-full text-left space-y-1">
                            <p className="font-bold text-white flex items-center gap-1.5">🖥️ Jak odebrać na komputerze:</p>
                            <p>Panel PESAM → <b>Archiwum Tarnów</b> → zakładka <b>"Do przetworzenia"</b></p>
                            <p>Kliknij <b>"🤖 Analizuj z AI"</b> → sprawdź → pobierz Word</p>
                        </div>

                        <button onClick={reset} className="w-full max-w-xs py-4 rounded-3xl bg-rose-600 hover:bg-rose-500 text-white font-black text-lg active:scale-95 transition shadow-lg">
                            🗂️ Nagraj kolejną teczkę
                        </button>
                        <link_1.default href="/plac" className="text-xs text-slate-500 hover:text-slate-300 underline underline-offset-4">← Menu główne</link_1.default>
                    </div>)}

                {/* ════ BŁĄD UPLOADU ════ */}
                {step === 'error' && (<div className="flex flex-col items-center justify-center py-12 space-y-5 text-center">
                        <div className="text-5xl">❌</div>
                        <div>
                            <h2 className="text-xl font-black text-white">Nie udało się wysłać</h2>
                            <p className="text-xs text-slate-400 mt-2 max-w-xs mx-auto">Sprawdź połączenie internetowe i spróbuj ponownie. Nagranie jest wciąż dostępne.</p>
                        </div>
                        <button onClick={function () { return setStep('preview'); }} className="w-full max-w-xs py-4 rounded-3xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base active:scale-95 transition">
                            🔄 Spróbuj wysłać ponownie
                        </button>
                        <button onClick={reset} className="text-xs text-slate-500 underline">Zacznij od nowa</button>
                    </div>)}
            </main>
        </div>);
}
