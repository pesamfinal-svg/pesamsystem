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
exports.maxDuration = exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var genai_1 = require("@google/genai");
var jsonrepair_1 = require("jsonrepair");
var pdf_lib_1 = require("pdf-lib");
var dns_1 = require("dns");
// Optymalizacja zapytań DNS w środowisku Node
dns_1.default.setDefaultResultOrder("ipv4first");
exports.dynamic = "force-dynamic";
exports.maxDuration = 300; // 5 minut - max na Cloud Run
var MODEL_LITE = "gemini-2.5-flash-lite";
var MODEL_CONVERTER = "gemini-2.5-flash";
// 🌍 Klient GLOBALNY (dla zadań lekkich: klasyfikacji)
var aiGlobal = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global"
});
// 🇪🇺 Klient REGIONALNY (dla ciężkich zadań: konwersji Markdown)
var aiRegional = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "europe-west4"
});
// Schemat zwracany przez klasyfikatora (Mózg Sensoryczny)
var CLASSIFIER_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        tags: { type: genai_1.Type.ARRAY, items: { type: genai_1.Type.STRING } },
        summary: { type: genai_1.Type.STRING },
        detailedElement: { type: genai_1.Type.STRING },
        containsTablesWithDimensions: { type: genai_1.Type.BOOLEAN },
        drawingPages: {
            type: genai_1.Type.ARRAY,
            items: { type: genai_1.Type.NUMBER },
            description: "Numery stron (liczone od 1), na których są rysunki techniczne, mapy, schematy ORAZ strony zawierające bezpośrednio powiązane z nimi opisy/legendy. Zwróć pustą tablicę, jeśli brak rysunków."
        },
        pageCount: { type: genai_1.Type.NUMBER },
        constructionDivisions: {
            type: genai_1.Type.ARRAY,
            description: "Hierarchiczny spis działów robót budowlanych/instalacyjnych znalezionych w dokumencie.",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    id: { type: genai_1.Type.STRING, description: "Numer działu np. '1.2', 'E.1', 'S.2'" },
                    name: { type: genai_1.Type.STRING, description: "Nazwa działu np. 'Instalacje elektryczne', 'Strop nad przelotnią'" },
                    pageStart: { type: genai_1.Type.NUMBER, description: "Strona, na której zaczyna się dział" }
                }
            }
        }
    },
    required: ["tags", "summary", "detailedElement", "containsTablesWithDimensions", "drawingPages", "pageCount"]
};
// 🛡️ Pancerny Retry API
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, fullText, isRateLimit, isSocketError, jitter, waitTime_1;
        var _a, _b, _c;
        if (retries === void 0) { retries = 5; }
        if (delay === void 0) { delay = 5000; }
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, fn()];
                case 1: return [2 /*return*/, _d.sent()];
                case 2:
                    error_1 = _d.sent();
                    fullText = "".concat(((_a = error_1 === null || error_1 === void 0 ? void 0 : error_1.toString) === null || _a === void 0 ? void 0 : _a.call(error_1)) || "", " ").concat(((_c = (_b = error_1 === null || error_1 === void 0 ? void 0 : error_1.cause) === null || _b === void 0 ? void 0 : _b.toString) === null || _c === void 0 ? void 0 : _c.call(_b)) || "");
                    isRateLimit = fullText.includes("429") || fullText.includes("RESOURCE_EXHAUSTED");
                    isSocketError = fullText.includes("UND_ERR_SOCKET") || fullText.includes("fetch failed") || fullText.includes("ECONNRESET") || fullText.includes("ETIMEDOUT");
                    if (!((isRateLimit || isSocketError) && retries > 0)) return [3 /*break*/, 4];
                    jitter = Math.random() * 3000;
                    waitTime_1 = delay + jitter;
                    console.warn("[FAZA 0/0.5 \u26A0\uFE0F] API Limit/Sie\u0107. Czekam ".concat(Math.round(waitTime_1 / 1000), "s..."));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, waitTime_1); })];
                case 3:
                    _d.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
// 🚄 Współbieżność zabezpieczająca limity pamięci i CPU
function runWithConcurrency(tasks, concurrency) {
    return __awaiter(this, void 0, void 0, function () {
        var results, executing, _loop_1, _i, tasks_1, task;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    results = [];
                    executing = new Set();
                    _loop_1 = function (task) {
                        var p;
                        return __generator(this, function (_b) {
                            switch (_b.label) {
                                case 0:
                                    p = task().then(function (res) { results.push(res); });
                                    executing.add(p);
                                    p.finally(function () { return executing.delete(p); });
                                    if (!(executing.size >= concurrency)) return [3 /*break*/, 2];
                                    return [4 /*yield*/, Promise.race(executing)];
                                case 1:
                                    _b.sent();
                                    _b.label = 2;
                                case 2: return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, tasks_1 = tasks;
                    _a.label = 1;
                case 1:
                    if (!(_i < tasks_1.length)) return [3 /*break*/, 4];
                    task = tasks_1[_i];
                    return [5 /*yield**/, _loop_1(task)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    _i++;
                    return [3 /*break*/, 1];
                case 4: return [4 /*yield*/, Promise.all(executing)];
                case 5:
                    _a.sent();
                    return [2 /*return*/, results];
            }
        });
    });
}
// 🛠️ Funkcja pomocnicza do rysunków
function groupConsecutivePages(pages) {
    if (pages.length === 0)
        return [];
    var sorted = __spreadArray([], pages, true).sort(function (a, b) { return a - b; });
    var groups = [];
    var start = sorted[0];
    var prev = sorted[0];
    for (var i = 1; i < sorted.length; i++) {
        if (sorted[i] === prev + 1) {
            prev = sorted[i];
        }
        else {
            groups.push({ start: start, end: prev });
            start = sorted[i];
            prev = sorted[i];
        }
    }
    groups.push({ start: start, end: prev });
    return groups;
}
/**
 * 🚀 METODA DZIEL I ŁĄCZ 4.1: (Z Systemowymi Kotwicami i Spisem Działów)
 */
function convertPdfToMarkdownInShadow(docSnap, bucketName, originalPdf, textPages, drawingPages, containsTables, drawingsFilename, constructionDivisions) {
    return __awaiter(this, void 0, void 0, function () {
        var docData, originalPath, mdPath, CHUNK_SIZE, totalTokensUsed, chunks, i, tasks, MAX_CONCURRENCY, results, drawingGroups, _i, drawingGroups_1, group, pageRange, anchorText, tocHeader, compiledMarkdown, bucket;
        var _this = this;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    docData = docSnap.data();
                    originalPath = docData.storagePath;
                    mdPath = "".concat(originalPath, ".md");
                    CHUNK_SIZE = containsTables ? 10 : 30;
                    totalTokensUsed = 0;
                    console.log("[FAZA 0.5 \uD83C\uDFD7\uFE0F] Konwersja MD dla ".concat(docData.fileName, " (Stron tekstu: ").concat(textPages.length, ")"));
                    chunks = [];
                    for (i = 0; i < textPages.length; i += CHUNK_SIZE) {
                        chunks.push({ pages: textPages.slice(i, i + CHUNK_SIZE) });
                    }
                    tasks = chunks.map(function (chunk) { return function () { return __awaiter(_this, void 0, void 0, function () {
                        var pagesToExtract, newPdf, pageIndices, copiedPages, newPdfBytes, base64Data, converterPrompt, result, tokens, chunkText;
                        var _this = this;
                        var _a, _b;
                        return __generator(this, function (_c) {
                            switch (_c.label) {
                                case 0:
                                    pagesToExtract = chunk.pages;
                                    console.log("[FAZA 0.5 \u2702\uFE0F] Wycianam i procesuj\u0119 paczk\u0119 tekstu: [".concat(pagesToExtract.join(", "), "]..."));
                                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                                case 1:
                                    newPdf = _c.sent();
                                    pageIndices = pagesToExtract.map(function (p) { return p - 1; });
                                    return [4 /*yield*/, newPdf.copyPages(originalPdf, pageIndices)];
                                case 2:
                                    copiedPages = _c.sent();
                                    copiedPages.forEach(function (page) { return newPdf.addPage(page); });
                                    return [4 /*yield*/, newPdf.save()];
                                case 3:
                                    newPdfBytes = _c.sent();
                                    base64Data = Buffer.from(newPdfBytes).toString("base64");
                                    converterPrompt = "\nJeste\u015B precyzyjnym konwerterem dokument\u00F3w budowlanych.\nZignoruj to, \u017Ce to wycinek z wi\u0119kszej ca\u0142o\u015Bci. Przeanalizuj i przepisz za\u0142\u0105czony fragment na format Markdown.\nZasady:\n".concat(containsTables
                                        ? "- ZACHOWAJ TABELE jako czyste tabele Markdown (| kolumna | kolumna |) i zachowaj wszystkie liczby, jednostki oraz przedmiary."
                                        : "- Przepisz tekst z zachowaniem oryginalnej struktury nagłówków (#, ##, ###).", "\n- Odpowiedz TYLKO i WY\u0141\u0104CZNIE tre\u015Bci\u0105 Markdown.\n");
                                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                                            return __generator(this, function (_a) {
                                                switch (_a.label) {
                                                    case 0: return [4 /*yield*/, aiRegional.models.generateContent({
                                                            model: MODEL_CONVERTER,
                                                            contents: [{
                                                                    role: "user",
                                                                    parts: [
                                                                        { text: converterPrompt },
                                                                        { inlineData: { data: base64Data, mimeType: "application/pdf" } }
                                                                    ]
                                                                }],
                                                            config: { temperature: 0.1 }
                                                        })];
                                                    case 1: return [2 /*return*/, _a.sent()];
                                                }
                                            });
                                        }); })];
                                case 4:
                                    result = _c.sent();
                                    tokens = ((_a = result.usageMetadata) === null || _a === void 0 ? void 0 : _a.totalTokenCount) || 0;
                                    chunkText = (_b = result.text) !== null && _b !== void 0 ? _b : "";
                                    chunkText = chunkText.replace(/```markdown/gi, "").replace(/```/g, "").trim();
                                    return [2 /*return*/, { start: pagesToExtract[0], text: "<!-- Wyci\u0105g ze stron: ".concat(pagesToExtract.join(", "), " -->\n").concat(chunkText), tokens: tokens }];
                            }
                        });
                    }); }; });
                    MAX_CONCURRENCY = 3;
                    return [4 /*yield*/, runWithConcurrency(tasks, MAX_CONCURRENCY)];
                case 1:
                    results = _a.sent();
                    totalTokensUsed = results.reduce(function (acc, curr) { return acc + curr.tokens; }, 0);
                    drawingGroups = groupConsecutivePages(drawingPages);
                    for (_i = 0, drawingGroups_1 = drawingGroups; _i < drawingGroups_1.length; _i++) {
                        group = drawingGroups_1[_i];
                        pageRange = group.start === group.end ? "strony ".concat(group.start) : "stron ".concat(group.start, " - ").concat(group.end);
                        anchorText = "\n> \u26A0\uFE0F **[SYSTEM PESAM - KOTWICA WIZUALNA]** \n> Z tego miejsca (".concat(pageRange, ") wyodr\u0119bniono rysunki techniczne/mapy do pliku: `").concat(drawingsFilename, "`.\n");
                        results.push({ start: group.start, text: anchorText.trim(), tokens: 0 });
                    }
                    results.sort(function (a, b) { return a.start - b.start; });
                    tocHeader = "";
                    if (constructionDivisions && constructionDivisions.length > 0) {
                        tocHeader = "# \uD83C\uDFD7\uFE0F SPIS DZIA\u0141\u00D3W ROB\u00D3T BUDOWLANYCH (Wykryty automatycznie)\n\n";
                        tocHeader += "> *Globalna mapa zakresu opracowana przez Klasyfikator PESAM*\n\n";
                        constructionDivisions.forEach(function (div) {
                            var indent = div.id ? (div.id.split('.').length - 1) : 0;
                            var prefix = "  ".repeat(Math.max(0, indent));
                            tocHeader += "".concat(prefix, "- **").concat(div.id || '-', "** \u2014 ").concat(div.name || 'Brak nazwy', " *(str. ").concat(div.pageStart || '?', ")*\n");
                        });
                        tocHeader += "\n---\n\n";
                    }
                    compiledMarkdown = tocHeader + results.map(function (r) { return r.text; }).join("\n\n---\n\n");
                    if (!(compiledMarkdown.length >= 50)) return [3 /*break*/, 4];
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    return [4 /*yield*/, bucket.file(mdPath).save(compiledMarkdown, {
                            contentType: "text/markdown; charset=utf-8",
                            metadata: { cacheControl: "no-cache" }
                        })];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, docSnap.ref.update({
                            storagePath: mdPath,
                            mimeType: "text/markdown",
                            isMarkdownCache: true,
                            originalStoragePath: originalPath,
                            constructionDivisions: constructionDivisions
                        })];
                case 3:
                    _a.sent();
                    console.log("[FAZA 0.5 \uD83C\uDFD7\uFE0F] \u2705 Zapisano posklejany Markdown ze Spisem Dzia\u0142\u00F3w (TOC)");
                    _a.label = 4;
                case 4: return [2 /*return*/, totalTokensUsed];
            }
        });
    });
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, tenderId, docsRef, snapshot, totalTokensUsed, bucketName, bucket, _loop_2, j, estimatedCostUSD_1, tenderRef_1, brainRef, localOrigin, error_2;
        var _this = this;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    _c.trys.push([0, 9, , 10]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _c.sent();
                    tenderId = body.tenderId;
                    if (!tenderId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak tenderId" }, { status: 400 })];
                    docsRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/documents"));
                    return [4 /*yield*/, docsRef.where("status", "==", "UPLOADED").get()];
                case 2:
                    snapshot = _c.sent();
                    if (snapshot.empty)
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Brak dokumentów do klasyfikacji." })];
                    totalTokensUsed = 0;
                    bucketName = process.env.STORAGE_BUCKET || "pesam-system-81165.firebasestorage.app";
                    bucket = admin_1.adminStorage.bucket(bucketName);
                    _loop_2 = function (j) {
                        var docSnap, docData, isPdf, fileUri_1, prompt_1, result, parsedResult, drawingPages, pageCount, constructionDivisions, fileBuffer, originalPdf, actualPageCount_1, textPages, p, originalFileName, drawingsFilename, drawingsPdf_1, copiedDrawings, drawingsStoragePath, drawingsPdfBytes, mdTokens, convErr_1, docError_1;
                        return __generator(this, function (_d) {
                            switch (_d.label) {
                                case 0:
                                    docSnap = snapshot.docs[j];
                                    docData = docSnap.data();
                                    _d.label = 1;
                                case 1:
                                    _d.trys.push([1, 16, , 18]);
                                    isPdf = (docData.mimeType || "").includes("pdf") || (docData.storagePath || "").toLowerCase().endsWith(".pdf");
                                    fileUri_1 = "gs://".concat(bucketName, "/").concat(docData.storagePath);
                                    prompt_1 = "\nJeste\u015B Klasyfikatorem Sensorycznym systemu kosztorysowego PESAM 3.0. \nOtrzymujesz CA\u0141Y dokument budowlany do przeskanowania (od deski do deski).\nTWOJE ZADANIE:\n1. Zwr\u00F3\u0107 JSON z tagami, streszczeniem i \u0142\u0105czn\u0105 liczb\u0105 stron.\n2. Zaznacz 'containsTablesWithDimensions': true dla tabel przedmiarowych.\n3. Wype\u0142nij 'drawingPages' numerami stron z rysunkami/mapami.\n4. BARDZO WA\u017BNE: Znajd\u017A \"Spis tre\u015Bci\" lub wylistowane nag\u0142\u00F3wki dzia\u0142\u00F3w w tabelach przedmiarowych.\n   Wyodr\u0119bnij WSZYSTKIE dzia\u0142y rob\u00F3t do 'constructionDivisions', \u0142\u0105cznie z dzia\u0142ami instalacyjnymi\n   (np. elektryka, sanitarna, wentylacja). Zachowaj oryginaln\u0105 numeracj\u0119 (np. \"d.1.3\", \"E.1\", \"S.2\").\n   Dla dokument\u00F3w bez spisu tre\u015Bci \u2014 wyodr\u0119bnij dzia\u0142y z pogrubionych nag\u0142\u00F3wk\u00F3w tabel (zazwyczaj to wiersze bez ilo\u015Bci i ceny).\n";
                                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                                            return __generator(this, function (_a) {
                                                switch (_a.label) {
                                                    case 0: return [4 /*yield*/, aiGlobal.models.generateContent({
                                                            model: MODEL_LITE,
                                                            contents: [{
                                                                    role: "user",
                                                                    parts: [
                                                                        { text: prompt_1 },
                                                                        { fileData: { fileUri: fileUri_1, mimeType: docData.mimeType || "application/pdf" } }
                                                                    ]
                                                                }],
                                                            config: {
                                                                temperature: 0.1,
                                                                responseMimeType: "application/json",
                                                                responseSchema: CLASSIFIER_SCHEMA
                                                            }
                                                        })];
                                                    case 1: return [2 /*return*/, _a.sent()];
                                                }
                                            });
                                        }); })];
                                case 2:
                                    result = _d.sent();
                                    parsedResult = JSON.parse((0, jsonrepair_1.jsonrepair)((_a = result.text) !== null && _a !== void 0 ? _a : "{}"));
                                    totalTokensUsed += ((_b = result.usageMetadata) === null || _b === void 0 ? void 0 : _b.totalTokenCount) || 0;
                                    drawingPages = parsedResult.drawingPages || [];
                                    pageCount = parsedResult.pageCount || 1;
                                    constructionDivisions = parsedResult.constructionDivisions || [];
                                    return [4 /*yield*/, docSnap.ref.update({
                                            tags: parsedResult.tags || [],
                                            summary: parsedResult.summary || "(brak)",
                                            detailedElement: parsedResult.detailedElement || "NIE_DOTYCZY",
                                            containsTablesWithDimensions: parsedResult.containsTablesWithDimensions || false,
                                            containsDrawings: drawingPages.length > 0,
                                            pageCount: pageCount,
                                            constructionDivisions: constructionDivisions,
                                            status: "CLASSIFIED",
                                            classifyModel: MODEL_LITE,
                                            updatedAt: new Date()
                                        })];
                                case 3:
                                    _d.sent();
                                    console.log("[FAZA 0 \uD83D\uDE80] Sklasyfikowano: ".concat(docData.fileName, ". Wykryto ").concat(constructionDivisions.length, " dzia\u0142\u00F3w g\u0142\u00F3wnych."));
                                    if (!isPdf) return [3 /*break*/, 15];
                                    return [4 /*yield*/, bucket.file(docData.storagePath).download()];
                                case 4:
                                    fileBuffer = (_d.sent())[0];
                                    return [4 /*yield*/, pdf_lib_1.PDFDocument.load(fileBuffer)];
                                case 5:
                                    originalPdf = _d.sent();
                                    actualPageCount_1 = originalPdf.getPageCount();
                                    drawingPages = __spreadArray([], new Set(drawingPages), true).filter(function (p) { return p >= 1 && p <= actualPageCount_1; }).sort(function (a, b) { return a - b; });
                                    textPages = [];
                                    for (p = 1; p <= actualPageCount_1; p++) {
                                        if (!drawingPages.includes(p))
                                            textPages.push(p);
                                    }
                                    originalFileName = docData.fileName || "dokument.pdf";
                                    drawingsFilename = drawingPages.length > 0
                                        ? originalFileName.replace(/\.pdf$/i, '_drawings.pdf')
                                        : "Brak";
                                    if (!(drawingPages.length > 0)) return [3 /*break*/, 11];
                                    return [4 /*yield*/, pdf_lib_1.PDFDocument.create()];
                                case 6:
                                    drawingsPdf_1 = _d.sent();
                                    return [4 /*yield*/, drawingsPdf_1.copyPages(originalPdf, drawingPages.map(function (p) { return p - 1; }))];
                                case 7:
                                    copiedDrawings = _d.sent();
                                    copiedDrawings.forEach(function (page) { return drawingsPdf_1.addPage(page); });
                                    drawingsStoragePath = docData.storagePath.replace(/\.pdf$/i, '_drawings.pdf');
                                    return [4 /*yield*/, drawingsPdf_1.save()];
                                case 8:
                                    drawingsPdfBytes = _d.sent();
                                    return [4 /*yield*/, bucket.file(drawingsStoragePath).save(drawingsPdfBytes, { contentType: "application/pdf" })];
                                case 9:
                                    _d.sent();
                                    return [4 /*yield*/, docSnap.ref.update({ drawingsStoragePath: drawingsStoragePath, hasSeparatedDrawings: true })];
                                case 10:
                                    _d.sent();
                                    _d.label = 11;
                                case 11:
                                    if (!(textPages.length > 0)) return [3 /*break*/, 15];
                                    _d.label = 12;
                                case 12:
                                    _d.trys.push([12, 14, , 15]);
                                    return [4 /*yield*/, convertPdfToMarkdownInShadow(docSnap, bucketName, originalPdf, textPages, drawingPages, parsedResult.containsTablesWithDimensions, drawingsFilename, constructionDivisions)];
                                case 13:
                                    mdTokens = _d.sent();
                                    totalTokensUsed += mdTokens;
                                    return [3 /*break*/, 15];
                                case 14:
                                    convErr_1 = _d.sent();
                                    console.warn("[FAZA 0.5 \uD83D\uDCC4] B\u0142\u0105d MD dla ".concat(docData.fileName, ":"), convErr_1);
                                    return [3 /*break*/, 15];
                                case 15: return [3 /*break*/, 18];
                                case 16:
                                    docError_1 = _d.sent();
                                    console.error("[FAZA 0 \uD83D\uDE80] B\u0142\u0105d dla dokumentu ".concat(docData.fileName, ":"), docError_1);
                                    return [4 /*yield*/, docSnap.ref.update({ status: "ERROR_CLASSIFYING", updatedAt: new Date() }).catch(function () { })];
                                case 17:
                                    _d.sent();
                                    return [3 /*break*/, 18];
                                case 18: return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, 1000); })];
                                case 19:
                                    _d.sent();
                                    return [2 /*return*/];
                            }
                        });
                    };
                    j = 0;
                    _c.label = 3;
                case 3:
                    if (!(j < snapshot.docs.length)) return [3 /*break*/, 6];
                    return [5 /*yield**/, _loop_2(j)];
                case 4:
                    _c.sent();
                    _c.label = 5;
                case 5:
                    j++;
                    return [3 /*break*/, 3];
                case 6:
                    estimatedCostUSD_1 = (totalTokensUsed / 1000) * 0.0003;
                    tenderRef_1 = admin_1.adminDb.collection("tenders").doc(tenderId);
                    return [4 /*yield*/, admin_1.adminDb.runTransaction(function (t) { return __awaiter(_this, void 0, void 0, function () {
                            var tenderDoc, currentBudget;
                            var _a;
                            return __generator(this, function (_b) {
                                switch (_b.label) {
                                    case 0: return [4 /*yield*/, t.get(tenderRef_1)];
                                    case 1:
                                        tenderDoc = _b.sent();
                                        if (tenderDoc.exists) {
                                            currentBudget = ((_a = tenderDoc.data()) === null || _a === void 0 ? void 0 : _a.budgetGuard) || { currentCostUSD: 0 };
                                            t.update(tenderRef_1, {
                                                status: "ORCHESTRATING",
                                                "budgetGuard.currentCostUSD": currentBudget.currentCostUSD + estimatedCostUSD_1,
                                                updatedAt: new Date()
                                            });
                                        }
                                        return [2 /*return*/];
                                }
                            });
                        }); })];
                case 7:
                    _c.sent();
                    brainRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/brain")).doc("main");
                    return [4 /*yield*/, brainRef.set({
                            phase: "PLANNING",
                            currentGoal: "Analiza struktury dokumentów i planowanie podziału prac.",
                            knownFacts: {},
                            missingData: [],
                            activeTaskIds: [],
                            pendingDecisions: [],
                            reasoningLog: ["Zakończono Fazę 0: System wykonał ekstrakcję dokumentów tekstowych oraz oddzielił rysunki techniczne do analizy wizualnej."],
                            totalCostUSD: estimatedCostUSD_1
                        }, { merge: true })];
                case 8:
                    _c.sent();
                    localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                    fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ tenderId: tenderId, trigger: "CLASSIFICATION_COMPLETE" })
                    }).catch(function () { });
                    fetch("".concat(localOrigin, "/api/technolog/glowny-technolog"), {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ tenderId: tenderId, trigger: "CLASSIFICATION_COMPLETE" })
                    }).catch(function () { });
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, tokensUsed: totalTokensUsed })];
                case 9:
                    error_2 = _c.sent();
                    console.error("[FAZA 0 🚀] Błąd krytyczny API:", error_2);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_2.message }, { status: 500 })];
                case 10: return [2 /*return*/];
            }
        });
    });
}
