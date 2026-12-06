"use strict";
/**
 * PESAM – Helper: uploadTenderDocument
 * Nowoczesny, bezserwerowy system przesyłania bezpośrednio do Google Cloud Storage (Signed URLs).
 * Eliminuje błędy pamięci serwera Next.js i limity wielkości plików.
 */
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
exports.ACCEPTED_MIME_TYPES = exports.MAX_UPLOAD_SIZE_BYTES = void 0;
exports.validateFileClient = validateFileClient;
exports.uploadTenderDocument = uploadTenderDocument;
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
// ── Stałe ────────────────────────────────────────────────────────────────────
exports.MAX_UPLOAD_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB na pojedynczy plik bezpośrednio do GCS
exports.ACCEPTED_MIME_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
};
// ── Walidacja po stronie klienta (przed GCS Signed URL) ──────────────────────
function validateFileClient(file) {
    if (file.size === 0) {
        return "Plik jest pusty.";
    }
    var isZip = file.name.toLowerCase().endsWith(".zip");
    if (isZip) {
        return "Przesyłanie plików ZIP zostało wyłączone na rzecz stabilności serwera. Proszę zaznaczyć i przesłać pliki PDF/XLSX bezpośrednio w oknie wyboru plików.";
    }
    if (file.size > exports.MAX_UPLOAD_SIZE_BYTES) {
        var sizeMB = (file.size / 1024 / 1024).toFixed(1);
        var limitMB = (exports.MAX_UPLOAD_SIZE_BYTES / 1024 / 1024).toFixed(1);
        return "Plik jest za du\u017Cy (".concat(sizeMB, " MB). Maksimum dla bezpo\u015Bredniego przesy\u0142u to ").concat(limitMB, " MB.");
    }
    if (!exports.ACCEPTED_MIME_TYPES[file.type]) {
        return "Nieobs\u0142ugiwany format pliku \"".concat(file.name, "\". Prze\u015Blij bezpo\u015Brednio pliki PDF, Excel, Word lub obrazy.");
    }
    return null; // Wszystko OK
}
// ── Główna funkcja wysyłająca bezpośrednio do Google Cloud Storage ────────────
function uploadTenderDocument(files, trends, onProgress) {
    return __awaiter(this, void 0, void 0, function () {
        var fileList, err, _i, fileList_1, file, clientError, formattedError, tenderId, tendersRef, newTenderDocRef, fileNames, totalFiles_1, _loop_1, i, initRes, err_1, message;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    fileList = files instanceof FileList
                        ? Array.from(files)
                        : Array.isArray(files)
                            ? files
                            : [files];
                    if (fileList.length === 0) {
                        err = "Brak plików do przesłania.";
                        onProgress === null || onProgress === void 0 ? void 0 : onProgress({ stage: "error", message: err });
                        throw new Error(err);
                    }
                    // Walidacja wszystkich plików przed uderzeniem do serwera
                    for (_i = 0, fileList_1 = fileList; _i < fileList_1.length; _i++) {
                        file = fileList_1[_i];
                        clientError = validateFileClient(file);
                        if (clientError) {
                            formattedError = "".concat(file.name, ": ").concat(clientError);
                            onProgress === null || onProgress === void 0 ? void 0 : onProgress({ stage: "error", message: formattedError });
                            throw new Error(formattedError);
                        }
                    }
                    onProgress === null || onProgress === void 0 ? void 0 : onProgress({
                        stage: "uploading",
                        percent: 1,
                        message: "Inicjalizacja rejestru bazy danych dla przetargu...",
                    });
                    tenderId = "";
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 8, , 9]);
                    tendersRef = (0, firestore_1.collection)(config_1.db, "tenders");
                    newTenderDocRef = (0, firestore_1.doc)(tendersRef);
                    tenderId = newTenderDocRef.id;
                    // 2. Utworzenie głównego dokumentu przetargu
                    return [4 /*yield*/, (0, firestore_1.setDoc)(newTenderDocRef, {
                            status: "CLASSIFYING",
                            createdAt: new Date(),
                            updatedAt: new Date(),
                            marketTrends: trends,
                            budgetGuard: {
                                maxBudgetUSD: 5.0,
                                currentCostUSD: 0,
                                limitReached: false,
                                iterationCount: 0,
                                maxIterations: 50
                            }
                        })];
                case 2:
                    // 2. Utworzenie głównego dokumentu przetargu
                    _a.sent();
                    fileNames = fileList.map(function (f) { return f.name; }).join(", ");
                    totalFiles_1 = fileList.length;
                    _loop_1 = function (i) {
                        var file, fileIndex, urlRes, errData, _b, url, storagePath, docRef;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    file = fileList[i];
                                    fileIndex = i;
                                    return [4 /*yield*/, fetch("/api/kosztorysant/generuj-url-gcs", {
                                            method: "POST",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                                tenderId: tenderId,
                                                fileName: file.name,
                                                mimeType: file.type
                                            })
                                        })];
                                case 1:
                                    urlRes = _c.sent();
                                    if (!!urlRes.ok) return [3 /*break*/, 3];
                                    return [4 /*yield*/, urlRes.json()];
                                case 2:
                                    errData = _c.sent();
                                    throw new Error("Nie uda\u0142o si\u0119 wygenerowa\u0107 bezpiecznego linku dla ".concat(file.name, ": ").concat(errData.error));
                                case 3: return [4 /*yield*/, urlRes.json()];
                                case 4:
                                    _b = _c.sent(), url = _b.url, storagePath = _b.storagePath;
                                    // KROK B: Przesłanie pliku bezpośrednio do GCS przez XMLHttpRequest z progress barem
                                    return [4 /*yield*/, uploadFileToSignedUrlWithProgress(url, file, function (filePercent) {
                                            // Obliczanie globalnego procentu dla wszystkich przesyłanych plików
                                            var globalPercent = Math.round(((fileIndex * 100) + filePercent) / totalFiles_1);
                                            onProgress === null || onProgress === void 0 ? void 0 : onProgress({
                                                stage: "uploading",
                                                percent: globalPercent,
                                                message: "Przesy\u0142anie bezpo\u015Brednie GCS: ".concat(file.name, " (").concat(filePercent, "%)"),
                                            });
                                        })];
                                case 5:
                                    // KROK B: Przesłanie pliku bezpośrednio do GCS przez XMLHttpRequest z progress barem
                                    _c.sent();
                                    docRef = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "tenders/".concat(tenderId, "/documents")));
                                    return [4 /*yield*/, (0, firestore_1.setDoc)(docRef, {
                                            fileName: file.name,
                                            storagePath: storagePath,
                                            mimeType: file.type || "application/octet-stream",
                                            sizeBytes: file.size,
                                            status: "UPLOADED",
                                            createdAt: new Date()
                                        })];
                                case 6:
                                    _c.sent();
                                    return [2 /*return*/];
                            }
                        });
                    };
                    i = 0;
                    _a.label = 3;
                case 3:
                    if (!(i < totalFiles_1)) return [3 /*break*/, 6];
                    return [5 /*yield**/, _loop_1(i)];
                case 4:
                    _a.sent();
                    _a.label = 5;
                case 5:
                    i++;
                    return [3 /*break*/, 3];
                case 6:
                    onProgress === null || onProgress === void 0 ? void 0 : onProgress({
                        stage: "analyzing",
                        message: "Dokumenty pomyślnie zapisane w chmurze. Wybudzanie Klasyfikatora (Faza 0)...",
                    });
                    return [4 /*yield*/, fetch("/api/kosztorysant/glowny-kosztorysant/inicjalizuj", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId })
                        })];
                case 7:
                    initRes = _a.sent();
                    if (!initRes.ok) {
                        console.warn("[UPLOAD CLIENT] Klasyfikator nie odpowiedział synchronicznie, proces ruszy asynchronicznie w tle.");
                    }
                    onProgress === null || onProgress === void 0 ? void 0 : onProgress({
                        stage: "done",
                        message: "Wszystkie dokumenty zainicjowane pomyślnie. Rój PESAM 3.0 aktywny!",
                    });
                    return [2 /*return*/, {
                            tenderId: tenderId,
                            projectName: "Przetarg ".concat(tenderId.slice(0, 6)),
                            filesCount: totalFiles_1,
                            reply: "Dokumenty [".concat(fileNames, "] zosta\u0142y pomy\u015Blnie przetransferowane bezpo\u015Brednio do chmury Google Cloud Storage. R\u00F3j rozpocz\u0105\u0142 prac\u0119.")
                        }];
                case 8:
                    err_1 = _a.sent();
                    message = err_1 instanceof Error ? err_1.message : "Błąd sieci podczas bezpośredniego przesyłania.";
                    onProgress === null || onProgress === void 0 ? void 0 : onProgress({ stage: "error", message: message });
                    throw new Error(message);
                case 9: return [2 /*return*/];
            }
        });
    });
}
// ── XMLHttpRequest dla PUT bezpośrednio do GCS ──────────────────────────────
function uploadFileToSignedUrlWithProgress(url, file, onFileProgress) {
    return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.upload.addEventListener("progress", function (event) {
            if (event.lengthComputable) {
                var percent = Math.round((event.loaded / event.total) * 100);
                onFileProgress(percent);
            }
        });
        xhr.addEventListener("load", function () {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            }
            else {
                reject(new Error("B\u0142\u0105d przesy\u0142ania bezpo\u015Bredniego do GCS: Status HTTP ".concat(xhr.status)));
            }
        });
        xhr.addEventListener("error", function () {
            reject(new Error("Połączenie z serwerem Google Cloud Storage zostało przerwane."));
        });
        xhr.addEventListener("timeout", function () {
            reject(new Error("Przekroczono limit czasu połączenia z Google Cloud Storage (30 minut)."));
        });
        xhr.open("PUT", url);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        xhr.timeout = 1800000; // 30 minut
        xhr.send(file);
    });
}
