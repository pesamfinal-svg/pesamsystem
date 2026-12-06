"use client";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = MobileVoiceOrderPage;
var react_1 = require("react");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var permissions_1 = require("@/lib/auth/permissions");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var config_1 = require("@/lib/firebase/config");
var offline_audio_1 = require("@/lib/db/offline-audio");
function MobileVoiceOrderPage() {
    var _this = this;
    var _a = (0, AuthContext_1.useAuth)(), user = _a.user, loading = _a.loading, signOut = _a.signOut;
    var router = (0, navigation_1.useRouter)();
    var _b = (0, react_1.useState)([]), sites = _b[0], setSites = _b[1];
    var _c = (0, react_1.useState)(""), selectedSiteId = _c[0], setSelectedSiteId = _c[1];
    var _d = (0, react_1.useState)(false), isRecording = _d[0], setIsRecording = _d[1];
    var _e = (0, react_1.useState)([]), offlineList = _e[0], setOfflineList = _e[1];
    var _f = (0, react_1.useState)(false), isSyncing = _f[0], setIsSyncing = _f[1];
    var _g = (0, react_1.useState)(""), syncProgress = _g[0], setSyncProgress = _g[1];
    var mediaRecorderRef = (0, react_1.useRef)(null);
    var audioChunksRef = (0, react_1.useRef)([]);
    (0, react_1.useEffect)(function () {
        if (user) {
            localStorage.setItem("pesam_logged_in", "true");
        }
    }, [user]);
    (0, react_1.useEffect)(function () {
        var isLocalLoggedIn = localStorage.getItem("pesam_logged_in") === "true";
        if (!loading && !user && !isLocalLoggedIn) {
            router.push("/login?redirect=/voice-order");
        }
    }, [user, loading, router]);
    (0, react_1.useEffect)(function () {
        if (!user)
            return;
        var loadData = function () { return __awaiter(_this, void 0, void 0, function () {
            var sitesSnap, allSites, userAssigned_1, filtered, err_1, cached, parsed;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.query)((0, firestore_1.collection)(config_1.db, "sites"), (0, firestore_1.orderBy)("name", "asc")))];
                    case 1:
                        sitesSnap = _a.sent();
                        allSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        userAssigned_1 = (user === null || user === void 0 ? void 0 : user.assignedSites) || [];
                        filtered = allSites.filter(function (s) {
                            return (userAssigned_1.includes("ALL") || userAssigned_1.includes(s.id)) &&
                                s.location !== "Wpis ręczny" && s.status !== "ZAKOŃCZONA";
                        });
                        setSites(filtered);
                        localStorage.setItem("pesam_sites_".concat(user.uid), JSON.stringify(filtered));
                        if (filtered.length === 1)
                            setSelectedSiteId(filtered[0].id);
                        return [3 /*break*/, 3];
                    case 2:
                        err_1 = _a.sent();
                        cached = localStorage.getItem("pesam_sites_".concat(user.uid));
                        if (cached) {
                            parsed = JSON.parse(cached);
                            setSites(parsed);
                            if (parsed.length === 1)
                                setSelectedSiteId(parsed[0].id);
                        }
                        return [3 /*break*/, 3];
                    case 3:
                        refreshOfflineList();
                        return [2 /*return*/];
                }
            });
        }); };
        loadData();
    }, [user]);
    var refreshOfflineList = function () { return __awaiter(_this, void 0, void 0, function () {
        var list;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, offline_audio_1.getOfflineRecordings)()];
                case 1:
                    list = _a.sent();
                    setOfflineList(list);
                    return [2 /*return*/];
            }
        });
    }); };
    var handleDownloadOffline = function () { return __awaiter(_this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            try {
                alert("Rozpoczynam zapisywanie plików dyktafonu w pamięci telefonu. Za chwilę ekran mrugnie.");
                window.location.reload();
            }
            catch (err) {
                alert("Błąd: " + err.message);
            }
            return [2 /*return*/];
        });
    }); };
    var startRecording = function () { return __awaiter(_this, void 0, void 0, function () {
        var stream_1, mediaRecorder, err_2;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!selectedSiteId)
                        return [2 /*return*/, alert("Najpierw wybierz budowę!")];
                    audioChunksRef.current = [];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, navigator.mediaDevices.getUserMedia({ audio: true })];
                case 2:
                    stream_1 = _a.sent();
                    mediaRecorder = new MediaRecorder(stream_1);
                    mediaRecorderRef.current = mediaRecorder;
                    mediaRecorder.ondataavailable = function (event) {
                        if (event.data.size > 0)
                            audioChunksRef.current.push(event.data);
                    };
                    mediaRecorder.onstop = function () { return __awaiter(_this, void 0, void 0, function () {
                        var audioBlob, selectedSite, newRecording;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    audioBlob = new Blob(audioChunksRef.current, { type: "audio/mp3" });
                                    selectedSite = sites.find(function (s) { return s.id === selectedSiteId; });
                                    newRecording = {
                                        id: "REC-".concat(Date.now()),
                                        siteId: selectedSiteId,
                                        siteName: (selectedSite === null || selectedSite === void 0 ? void 0 : selectedSite.name) || "Nieznana",
                                        audioBlob: audioBlob,
                                        createdAt: new Date().toISOString()
                                    };
                                    return [4 /*yield*/, (0, offline_audio_1.saveRecordingOffline)(newRecording)];
                                case 1:
                                    _a.sent();
                                    refreshOfflineList();
                                    stream_1.getTracks().forEach(function (track) { return track.stop(); });
                                    return [2 /*return*/];
                            }
                        });
                    }); };
                    mediaRecorder.start();
                    setIsRecording(true);
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    alert("Błąd mikrofonu: " + err_2.message);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    var stopRecording = function () {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
    };
    var handleSyncRecordings = function () { return __awaiter(_this, void 0, void 0, function () {
        var storage, i, rec, fileRef, fileUrl, voiceDocRef, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (offlineList.length === 0)
                        return [2 /*return*/];
                    setIsSyncing(true);
                    storage = (0, storage_1.getStorage)();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 9, 10, 11]);
                    i = 0;
                    _a.label = 2;
                case 2:
                    if (!(i < offlineList.length)) return [3 /*break*/, 8];
                    rec = offlineList[i];
                    setSyncProgress("Wysy\u0142anie: ".concat(i + 1, " z ").concat(offlineList.length, "..."));
                    fileRef = (0, storage_1.ref)(storage, "voice_orders/".concat(user === null || user === void 0 ? void 0 : user.uid, "/").concat(rec.id, ".mp3"));
                    return [4 /*yield*/, (0, storage_1.uploadBytes)(fileRef, rec.audioBlob)];
                case 3:
                    _a.sent();
                    return [4 /*yield*/, (0, storage_1.getDownloadURL)(fileRef)];
                case 4:
                    fileUrl = _a.sent();
                    voiceDocRef = (0, firestore_1.doc)(config_1.db, "voiceOrders", rec.id);
                    return [4 /*yield*/, (0, firestore_1.setDoc)(voiceDocRef, {
                            id: rec.id,
                            siteId: rec.siteId,
                            siteName: rec.siteName,
                            userId: user === null || user === void 0 ? void 0 : user.uid,
                            userName: "".concat(user === null || user === void 0 ? void 0 : user.firstName, " ").concat(user === null || user === void 0 ? void 0 : user.lastName),
                            audioUrl: fileUrl,
                            status: "PENDING",
                            createdAt: rec.createdAt
                        })];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, (0, offline_audio_1.deleteOfflineRecording)(rec.id)];
                case 6:
                    _a.sent();
                    _a.label = 7;
                case 7:
                    i++;
                    return [3 /*break*/, 2];
                case 8:
                    alert("✅ Wszystkie notatki zostały przesłane do systemu!");
                    refreshOfflineList();
                    return [3 /*break*/, 11];
                case 9:
                    err_3 = _a.sent();
                    alert("Błąd synchronizacji: " + err_3.message);
                    return [3 /*break*/, 11];
                case 10:
                    setIsSyncing(false);
                    setSyncProgress("");
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    if (loading)
        return <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white font-bold">Ładowanie...</div>;
    if (!user)
        return null;
    var canUse = (0, permissions_1.hasPermission)("voiceOrdering", user.rolePermissions, user.permissionOverrides);
    if (!canUse) {
        return (<div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center">
                <span className="text-5xl">⚠️</span>
                <p className="font-bold mt-4">Brak uprawnień do dyktafonu.</p>
                <p className="text-xs text-slate-400 mt-1">Skontaktuj się z administratorem PESAM.</p>
                <button onClick={function () { return signOut(); }} className="mt-6 px-6 py-2.5 bg-red-600 rounded-xl text-xs font-bold uppercase">Wyloguj</button>
            </div>);
    }
    return (<div className="min-h-[100dvh] bg-slate-900 text-white flex flex-col justify-between p-5 select-none overflow-hidden">

            <div className="flex justify-between items-center pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                    <span className="text-xl">🎙️</span>
                    <span className="font-black text-sm tracking-widest text-blue-400 uppercase">PESAM VOICE</span>
                </div>
                <div className="flex gap-2">
                    <button onClick={handleDownloadOffline} className="text-[10px] font-black text-green-400 border border-green-500/20 px-3 py-1.5 rounded-lg bg-green-500/5 hover:bg-green-500/10 shadow-sm" title="Zapisz do pracy bez internetu">
                        ⬇️ POBIERZ OFFLINE
                    </button>
                    <button onClick={function () {
            if (confirm("Czy chcesz się wylogować?")) {
                localStorage.removeItem("pesam_logged_in");
                signOut();
            }
        }} className="text-[10px] font-black text-red-400 border border-red-500/20 px-3 py-1.5 rounded-lg bg-red-500/5 hover:bg-red-500/10">
                        WYLOGUJ
                    </button>
                </div>
            </div>

            <div className="my-4 bg-slate-800/60 p-4 rounded-2xl border border-slate-800/80">
                <label className="block text-[9px] font-black text-slate-400 uppercase tracking-wider mb-2">Budowa docelowa:</label>
                {sites.length === 0 ? (<p className="text-xs text-red-400 font-bold">Brak przypisanych budów.</p>) : sites.length === 1 ? (<p className="text-sm font-black text-blue-400">🏢 {sites[0].name}</p>) : (<select value={selectedSiteId} onChange={function (e) { return setSelectedSiteId(e.target.value); }} className="w-full p-3 bg-slate-800 border-2 border-slate-700 rounded-xl text-xs font-black text-white outline-none focus:border-blue-500 cursor-pointer">
                        <option value="">-- Wybierz budowę --</option>
                        {sites.map(function (s) { return <option key={s.id} value={s.id}>{s.name}</option>; })}
                    </select>)}
            </div>

            <div className="flex-1 flex flex-col items-center justify-center my-6">
                {isRecording ? (<button onClick={stopRecording} className="w-40 h-40 rounded-full bg-red-600 text-white font-black text-xs shadow-2xl flex flex-col items-center justify-center gap-2 border-8 border-red-900/50 animate-pulse active:scale-95 transition">
                        <span className="text-3xl">⏹️</span>
                        <span>ZAKOŃCZ</span>
                    </button>) : (<button onClick={startRecording} className="w-40 h-40 rounded-full bg-blue-600 text-white font-black text-xs shadow-2xl flex flex-col items-center justify-center gap-2 border-8 border-blue-900/50 active:scale-95 transition-all">
                        <span className="text-4xl">🎙️</span>
                        <span>NAGRAJ</span>
                    </button>)}
                <p className="text-xs font-bold text-slate-500 mt-5 h-4">
                    {isRecording ? "🔴 Nagrywanie... Mów do telefonu" : "Dotknij okręgu, aby nagrać zamówienie"}
                </p>
            </div>

            <div className="bg-slate-850 border border-slate-800/80 p-4 rounded-2xl">
                <div className="flex justify-between items-center mb-3">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Oczekujące w telefonie ({offlineList.length})</span>
                    {offlineList.length > 0 && !isSyncing && (<button onClick={handleSyncRecordings} className="bg-green-600 hover:bg-green-700 text-white font-black text-[10px] uppercase px-3 py-1.5 rounded-lg shadow-md transition">
                            🔄 Synchronizuj
                        </button>)}
                </div>

                {isSyncing && (<div className="bg-blue-600 text-white font-bold p-3 rounded-xl text-center text-xs animate-pulse mb-2">
                        {syncProgress}
                    </div>)}

                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {offlineList.length === 0 ? (<p className="text-[11px] text-center text-slate-500 py-3 italic">Wszystkie notatki wysłane. Brak nagrań offline.</p>) : (offlineList.map(function (rec) { return (<div key={rec.id} className="flex justify-between items-center bg-slate-800/50 p-2.5 rounded-xl border border-slate-800 text-xs">
                                <div className="min-w-0 flex-1 pr-3">
                                    <p className="font-bold text-slate-300 truncate">🏢 {rec.siteName}</p>
                                    <p className="text-[10px] text-slate-500 mt-0.5">{new Date(rec.createdAt).toLocaleTimeString()}</p>
                                </div>
                                <button onClick={function () { return __awaiter(_this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            if (!confirm("Usunąć to nagranie?")) return [3 /*break*/, 2];
                            return [4 /*yield*/, (0, offline_audio_1.deleteOfflineRecording)(rec.id)];
                        case 1:
                            _a.sent();
                            refreshOfflineList();
                            _a.label = 2;
                        case 2: return [2 /*return*/];
                    }
                });
            }); }} className="text-red-400 hover:text-red-500 font-bold px-2 text-base">&times;</button>
                            </div>); }))}
                </div>
            </div>
        </div>);
}
