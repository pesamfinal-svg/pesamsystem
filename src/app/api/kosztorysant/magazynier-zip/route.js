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
exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
// @ts-ignore - AdmZip może nie mieć wbudowanych typów w niektórych konfiguracjach TS, ignorujemy to ostrzeżenie
var adm_zip_1 = require("adm-zip");
exports.dynamic = "force-dynamic";
// Słownik pomocniczy do określania typu MIME na podstawie rozszerzenia pliku
function determineMimeType(fileName) {
    var _a;
    var ext = (_a = fileName.split('.').pop()) === null || _a === void 0 ? void 0 : _a.toLowerCase();
    switch (ext) {
        case 'pdf': return 'application/pdf';
        case 'zip': return 'application/zip';
        case 'png': return 'image/png';
        case 'jpg':
        case 'jpeg': return 'image/jpeg';
        case 'xls':
        case 'xlsx': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        default: return 'application/octet-stream';
    }
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, contentType, formData, files, marketTrendsRaw, marketTrends, tenderRef, bucketName, bucket, batch, extractedFiles, _i, files_1, file, fileArrayBuffer, fileBuffer, zip, zipEntries, _a, zipEntries_1, entry, extractedBuffer, determinedMime, _b, extractedFiles_1, extracted, storagePath, fileRef, docRef, localOrigin, error_1;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    _c.trys.push([0, 12, , 15]);
                    console.log("[MAGAZYNIER ZIP 📦] Rozpoczynam obsługę żądania uploadu pliku...");
                    contentType = req.headers.get("content-type") || "";
                    if (!contentType.includes("multipart/form-data")) {
                        console.error("[MAGAZYNIER ZIP 📦] Błąd: Żądanie nie jest typu multipart/form-data.");
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Żądanie musi być typu multipart/form-data" }, { status: 400 })];
                    }
                    return [4 /*yield*/, req.formData()];
                case 1:
                    formData = _c.sent();
                    files = formData.getAll("file");
                    marketTrendsRaw = (formData.get("trends") || formData.get("marketTrends"));
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Odebrano pliki: ".concat(files.length, " szt. Narzuty kosztorysowe (raw): ").concat(marketTrendsRaw));
                    if (files.length === 0) {
                        console.error("[MAGAZYNIER ZIP 📦] Błąd: Brak plików w polu 'file'.");
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak plików w żądaniu (pole 'file')" }, { status: 400 })];
                    }
                    // 2. Generowanie unikalnego ID przetargu w bazie danych
                    tenderId = admin_1.adminDb.collection("tenders").doc().id;
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Wygenerowano nowe tenderId dla projektu: ".concat(tenderId));
                    marketTrends = marketTrendsRaw ? JSON.parse(marketTrendsRaw) : {
                        laborAdjustment: 0,
                        materialAdjustment: 0,
                        equipmentAdjustment: 0,
                        kp: 65,
                        zysk: 12
                    };
                    // 3. Rejestracja dokumentu głównego przetargu (Standard 1)
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Tworz\u0119 dokument g\u0142\u00F3wny tenders/".concat(tenderId, " w bazie Firestore..."));
                    tenderRef = admin_1.adminDb.collection("tenders").doc(tenderId);
                    return [4 /*yield*/, tenderRef.set({
                            status: "CLASSIFYING",
                            createdAt: new Date(),
                            updatedAt: new Date(),
                            marketTrends: marketTrends,
                            budgetGuard: {
                                maxBudgetUSD: 5.0,
                                currentCostUSD: 0,
                                limitReached: false,
                                iterationCount: 0,
                                maxIterations: 50
                            }
                        })];
                case 2:
                    _c.sent();
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    batch = admin_1.adminDb.batch();
                    extractedFiles = [];
                    _i = 0, files_1 = files;
                    _c.label = 3;
                case 3:
                    if (!(_i < files_1.length)) return [3 /*break*/, 6];
                    file = files_1[_i];
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Przetwarzam plik: ".concat(file.name, " (Rozmiar: ").concat(file.size, " bajt\u00F3w, Typ: ").concat(file.type, ")"));
                    return [4 /*yield*/, file.arrayBuffer()];
                case 4:
                    fileArrayBuffer = _c.sent();
                    fileBuffer = Buffer.from(new Uint8Array(fileArrayBuffer).buffer);
                    if (file.name.endsWith(".zip") || file.type === "application/zip") {
                        console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Wykryto plik ZIP: ".concat(file.name, ". Rozpakowuj\u0119 w pami\u0119ci RAM..."));
                        zip = new adm_zip_1.default(fileBuffer);
                        zipEntries = zip.getEntries();
                        console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] ZIP zawiera ".concat(zipEntries.length, " wpis\u00F3w."));
                        for (_a = 0, zipEntries_1 = zipEntries; _a < zipEntries_1.length; _a++) {
                            entry = zipEntries_1[_a];
                            // Pomijamy foldery i pliki ukryte systemowo (np. z systemów macOS)
                            if (entry.isDirectory || entry.entryName.startsWith("__MACOSX") || entry.name.startsWith(".")) {
                                console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Pomijam wpis katalogowy lub systemowy: ".concat(entry.entryName));
                                continue;
                            }
                            extractedBuffer = entry.getData();
                            determinedMime = determineMimeType(entry.name);
                            console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Rozpakowano plik: ".concat(entry.name, " (").concat(extractedBuffer.length, " bajt\u00F3w). Typ MIME: ").concat(determinedMime));
                            extractedFiles.push({
                                name: entry.name,
                                buffer: extractedBuffer,
                                mime: determinedMime
                            });
                        }
                    }
                    else {
                        console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Wykryto plik pojedynczy: ".concat(file.name, "."));
                        extractedFiles.push({
                            name: file.name,
                            buffer: fileBuffer,
                            mime: file.type || determineMimeType(file.name)
                        });
                    }
                    _c.label = 5;
                case 5:
                    _i++;
                    return [3 /*break*/, 3];
                case 6:
                    if (extractedFiles.length === 0) {
                        console.error("[MAGAZYNIER ZIP 📦] Archiwum ZIP nie zawierało żadnych poprawnych plików.");
                        throw new Error("Archiwum ZIP nie zawiera żadnych poprawnych plików.");
                    }
                    // 5. Zapis plików do Google Cloud Storage i rejestracja metadanych w Firestore
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] \u0141\u0105cznie do zapisu w Storage przygotowano ".concat(extractedFiles.length, " plik\u00F3w."));
                    _b = 0, extractedFiles_1 = extractedFiles;
                    _c.label = 7;
                case 7:
                    if (!(_b < extractedFiles_1.length)) return [3 /*break*/, 10];
                    extracted = extractedFiles_1[_b];
                    storagePath = "tenders/".concat(tenderId, "/documents/").concat(extracted.name);
                    fileRef = bucket.file(storagePath);
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Zapisuj\u0119 fizycznie plik w chmurze GCS: ".concat(storagePath));
                    return [4 /*yield*/, fileRef.save(extracted.buffer, {
                            metadata: { contentType: extracted.mime }
                        })];
                case 8:
                    _c.sent();
                    docRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents")).doc();
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Rejestruj\u0119 metadane dokumentu w Firestore: ".concat(docRef.id, " (").concat(extracted.name, ")"));
                    batch.set(docRef, {
                        fileName: extracted.name,
                        storagePath: storagePath,
                        mimeType: extracted.mime,
                        sizeBytes: extracted.buffer.length,
                        status: "UPLOADED",
                        createdAt: new Date()
                    });
                    _c.label = 9;
                case 9:
                    _b++;
                    return [3 /*break*/, 7];
                case 10:
                    // Zatwierdzamy transakcję zapisu Firestore w paczce (batch)
                    console.log("[MAGAZYNIER ZIP 📦] Zapisuję metadane do Firestore w paczce batch...");
                    return [4 /*yield*/, batch.commit()];
                case 11:
                    _c.sent();
                    console.log("[MAGAZYNIER ZIP 📦] Batch zapisany pomyślnie.");
                    localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Wybudzam asynchronicznie Klasyfikator (Faz\u0119 0) przez bezpieczny loopback: ".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant/inicjalizuj"));
                    fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant/inicjalizuj"), {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ tenderId: tenderId })
                    }).catch(function (err) {
                        console.error("[MAGAZYNIER ZIP 📦] Nie udało się automatycznie wywołać loopbacka Fazy 0:", err);
                    });
                    console.log("[MAGAZYNIER ZIP 📦] Upload zakończony sukcesem. Zwracam tenderId do klienta.");
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            tenderId: tenderId,
                            message: "Wgrano pomy\u015Blnie ".concat(extractedFiles.length, " plik\u00F3w.")
                        })];
                case 12:
                    error_1 = _c.sent();
                    console.error("[MAGAZYNIER ZIP 📦] ❌ Błąd krytyczny Magazyniera ZIP:", error_1);
                    if (!tenderId) return [3 /*break*/, 14];
                    console.log("[MAGAZYNIER ZIP \uD83D\uDCE6] Ze wzgl\u0119du na b\u0142\u0105d, oznaczam projekt ".concat(tenderId, " statusem ERROR."));
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders").doc(tenderId).update({ status: "ERROR" }).catch(function () { })];
                case 13:
                    _c.sent();
                    _c.label = 14;
                case 14: return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message }, { status: 500 })];
                case 15: return [2 /*return*/];
            }
        });
    });
}
