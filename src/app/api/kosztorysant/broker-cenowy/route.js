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
exports.dynamic = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var admin_1 = require("@/lib/firebase/admin");
var firestore_1 = require("firebase-admin/firestore");
var genai_1 = require("@google/genai");
var jsonrepair_1 = require("jsonrepair");
exports.dynamic = "force-dynamic";
// ---> TUTAJ DODAJESZ TĘ LINIJKĘ: <---
var MODEL_FLASH = "gemini-2.5-flash";
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || "pesam-system-81165",
    location: "global" // Dzialajace zapytanie, dla wyjsc poza USA limity!
});
// Zabezpieczający Exponential Pacing Limit Quota u Brokera, na tysiącach szukajek B2B !
function callGeminiWithRetry(fn_1) {
    return __awaiter(this, arguments, void 0, function (fn, retries, delay) {
        var error_1, errorText, isRateLimit;
        if (retries === void 0) { retries = 3; }
        if (delay === void 0) { delay = 3000; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 5]);
                    return [4 /*yield*/, fn()];
                case 1: return [2 /*return*/, _a.sent()];
                case 2:
                    error_1 = _a.sent();
                    errorText = error_1.toString() || "";
                    isRateLimit = errorText.includes("429") || errorText.includes("RESOURCE_EXHAUSTED");
                    if (!(isRateLimit && retries > 0)) return [3 /*break*/, 4];
                    console.warn("[BROKER R-M-S \uD83D\uDCB0] Siec rozgrzana u wycen! Chmur odpoczywa: ".concat(delay / 1000, "s do podj\u0119cia nowej puli RMS!"));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, delay); })];
                case 3:
                    _a.sent();
                    return [2 /*return*/, callGeminiWithRetry(fn, retries - 1, delay * 2)];
                case 4: throw error_1;
                case 5: return [2 /*return*/];
            }
        });
    });
}
// Błyskotliwa Nowatorska Schemata wyliczeniowa 
var BROKER_RMS_SCHEMA = {
    type: genai_1.Type.OBJECT,
    properties: {
        prices: {
            type: genai_1.Type.ARRAY,
            description: "Odłowiona paleta wycen dla hurtownego lub parametrycznie wykonanego składu rynków (Polska).",
            items: {
                type: genai_1.Type.OBJECT,
                properties: {
                    id: { type: genai_1.Type.STRING },
                    R_KosztNetto: { type: genai_1.Type.NUMBER, description: "Taryfikacja Pracy i brygady [Robocizna na 1 JEDNOSTKĘ (z kosztami pobocznymi)] zł" },
                    M_KosztHurtowyNetto: { type: genai_1.Type.NUMBER, description: "B2B [Materiał]: Czysto materiał bez prac narzutowych z katalogów KNR" },
                    S_KosztSprzetuNetto: { type: genai_1.Type.NUMBER, description: "[Sprzęt ciężki lub elektronarzedzi do tego procesu mierzona roboczo, zl za M2 itp]" },
                    bazaCennikowZrodla: { type: genai_1.Type.STRING, description: "Link lub krótka adnotacja katalogu norm dla audytu np(Ceny bistyp, Sekocenbud hurt budowlane XYZ.pl )" }
                },
                required: ["id", "R_KosztNetto", "M_KosztHurtowyNetto", "S_KosztSprzetuNetto", "bazaCennikowZrodla"]
            }
        }
    },
    required: ["prices"]
};
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var tenderId, taskId, isSuccess, body, taskRef, taskDoc, taskData_1, estimateRef, sectionsSnap, totalTokensUsed, pricedItemsCount, globalBatch, _loop_1, _i, _a, sectionDoc, costToDBStore, errx_1, localOrigin;
        var _this = this;
        var _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    isSuccess = false;
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 13, 16, 17]);
                    return [4 /*yield*/, req.json()];
                case 2:
                    body = _d.sent();
                    tenderId = body.tenderId;
                    taskId = body.taskId;
                    console.log("[BROKER R-M-S \uD83D\uDCB0] Powitanie i przygotowywanie stopy Bazy R-M-S! tenderId: ".concat(tenderId, ", taskId: ").concat(taskId));
                    if (!tenderId || !taskId)
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak Danych / tenderId / Tasku" }, { status: 400 })];
                    taskRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId);
                    return [4 /*yield*/, taskRef.get()];
                case 3:
                    taskDoc = _d.sent();
                    if (!taskDoc.exists)
                        throw new Error("Pojedyńczy Agent Task od Mózgu - zginął bezpowrotnie.");
                    taskData_1 = taskDoc.data();
                    if (taskData_1.status !== "PENDING") {
                        return [2 /*return*/, server_1.NextResponse.json({ message: "Szybka autoblokada, zignorowano!" })];
                    }
                    console.log("[BROKER R-M-S 💰] Status IN_PROGRESS ... Poszukuje bezpośrednio w Rzeczywistych Szufladach Gotowych Do Kosztorysu.");
                    return [4 /*yield*/, taskRef.update({ status: "IN_PROGRESS", updatedAt: new Date() })];
                case 4:
                    _d.sent();
                    estimateRef = admin_1.adminDb.collection("tenders/".concat(tenderId, "/estimate"));
                    return [4 /*yield*/, estimateRef.where("status", "==", "QUANTITY_READY").get()];
                case 5:
                    sectionsSnap = _d.sent();
                    if (!sectionsSnap.empty) return [3 /*break*/, 7];
                    console.log("[BROKER R-M-S \uD83D\uDCB0] Portfele Koszt\u00F3w zamnkniete w sekcjach... Oczekuje bez operacji Bazy z sieci Internet. -> Ko\u0144cz\u0119 Proces Taskiem jako Pusto got\u00F3wk\u0119");
                    return [4 /*yield*/, taskRef.update({ status: "DONE", rawResult: { message: "Sekcje na dzisiaj opróznione lub nie wyłożono kosztorysu gotowych item's." }, processedByBrain: false, updatedAt: new Date() })];
                case 6:
                    _d.sent();
                    isSuccess = true;
                    return [2 /*return*/, server_1.NextResponse.json({ message: "Sekcje Empty!" })];
                case 7:
                    totalTokensUsed = 0;
                    pricedItemsCount = 0;
                    globalBatch = admin_1.adminDb.batch();
                    _loop_1 = function (sectionDoc) {
                        var sectionId, itemsSnap, itemsInDB, searchQueryInput, rmbQueryHurtBroker, searchResult, structuredResponses, responseMapDict, calculatedTotalValueOnEstimatorDBLevel, _e, _f, itemDBCache, liveObj, fetchedAgentBreak, jnTotNetto, modifiedTransaprentAdnotationDescp;
                        return __generator(this, function (_g) {
                            switch (_g.label) {
                                case 0:
                                    sectionId = sectionDoc.id;
                                    return [4 /*yield*/, estimateRef.doc(sectionId).collection("items").get()];
                                case 1:
                                    itemsSnap = _g.sent();
                                    itemsInDB = itemsSnap.docs.map(function (d) { return (__assign({ dbId: d.id }, d.data())); });
                                    if (itemsInDB.length === 0)
                                        return [2 /*return*/, "continue"];
                                    console.log("[BROKER R-M-S \uD83D\uDCB0] Badanie Urywane dla ".concat(itemsInDB.length, " cyfry Itemow - Przyjmuje zapytania z Hurtowi.. "));
                                    searchQueryInput = itemsInDB.map(function (i) {
                                        return "Dok_ID: ".concat(i.dbId, " | Norma/Typ: ").concat(i.KNR_ref || i.pozycja, " | Robota In\u017C.: ").concat(i.opis.substring(0, 60), " | Unit: ").concat(i.jednostka);
                                    }).join("\n");
                                    rmbQueryHurtBroker = "Jeste\u015B pot\u0119\u017Cnym Gieldowo Zmieszanym Brokerem Wycen w sieci Polskich Dystrybucji Norm / U\u017Cywaj\u0105cym B2B standardu rynkowego.  \n Przemebluj dla inwestora, i poinformuj Googlem Ceny Z KROJON\u0104 Struktur\u0105 M/S/R - na dzisiejszy kwarta\u0142 rynkowych podzespo\u0142ow in\u017Cynierstwa dla ni\u017Cszych element\u00F3w:\n".concat(searchQueryInput, " \n\nMiej na uchu by oddala\u0107 sklepy OBI Casto za nie-inzynieryjne odleglo\u015Bci marz hurtowi dla budowla\u0144ca!. Pami\u0119taj nie wymyslaj radosnego tekstu , bad\u017A jak precyzyjnie operuj\u0105cy skalpel z JSON - bo plynem API na puste zwarcie wyrzuci Tw\u00F3j cyfrowy wysil na szkode Kosztorysa Firmie budowy - wiec TYLKO rycza\u0142ty dla 1 Jednostki M/S/R, by system po drugiej to odliczy\u0142 ze mianownika u ilo\u015Bciowych . Je\u015Bli KNR/RMS po szukaniach ma S= 0 to ustaw zero (np Rysownik murarstwa), M - Ustal . Sztywna cena pod hurtownie Netto PL. Wystarcz by by\u0142a przyblizna 85%. \nWype\u0142nij id jako w \"Dok_ID\" po badaniach...");
                                    return [4 /*yield*/, callGeminiWithRetry(function () { return __awaiter(_this, void 0, void 0, function () {
                                            return __generator(this, function (_a) {
                                                switch (_a.label) {
                                                    case 0: return [4 /*yield*/, ai.models.generateContent({
                                                            model: taskData_1.modelOverride || MODEL_FLASH, // U Brokera Zalezalo czy puszczac cenniki - ale Flash w GCloud z narzuted GOOGLe-S Groundning odwala tutaj cuda ! Tnie tokeny o mili-grosze - Dziwne wahanie pingu minimalnie mniejsze dla hurt .  
                                                            contents: rmbQueryHurtBroker, // Skonsolide bez błędów w złącznym Typo  
                                                            config: {
                                                                tools: [{ googleSearch: {} }],
                                                                temperature: 0.1,
                                                                responseMimeType: "application/json",
                                                                responseSchema: BROKER_RMS_SCHEMA
                                                            }
                                                        })];
                                                    case 1: return [2 /*return*/, _a.sent()];
                                                }
                                            });
                                        }); })];
                                case 2:
                                    searchResult = _g.sent();
                                    console.log("[BROKER R-M-S 💰] Uzykał rynnę kwotowania od hurtowieni! Ukladam je wg id...");
                                    structuredResponses = JSON.parse((0, jsonrepair_1.jsonrepair)((_b = searchResult.text) !== null && _b !== void 0 ? _b : "{}"));
                                    totalTokensUsed += ((_c = searchResult.usageMetadata) === null || _c === void 0 ? void 0 : _c.totalTokenCount) || 0;
                                    responseMapDict = new Map((structuredResponses.prices || []).map(function (bData) { return [bData.id, bData]; }));
                                    calculatedTotalValueOnEstimatorDBLevel = 0;
                                    // Loop Przebiega wszystkie Item z Tabela DB w locie zapisując "Aktualności", uwalnianym CUDEM transparentnych śladow - Zmiana R/M/S prosto we `OPIS` - byś Pan Inzynier zobaczył w GUI koszt z suwakem - po jaku narzuca mu !. 
                                    for (_e = 0, _f = itemsSnap.docs; _e < _f.length; _e++) {
                                        itemDBCache = _f[_e];
                                        liveObj = itemDBCache.data();
                                        fetchedAgentBreak = responseMapDict.get(itemDBCache.id) || null;
                                        if (fetchedAgentBreak) {
                                            jnTotNetto = (Number(fetchedAgentBreak.R_KosztNetto) || 0) + (Number(fetchedAgentBreak.M_KosztHurtowyNetto) || 0) + (Number(fetchedAgentBreak.S_KosztSprzetuNetto) || 0);
                                            // Dokładany narzut Mnożony dla Sekcji z sumowania (Dobra architekturowa statyst) !   
                                            calculatedTotalValueOnEstimatorDBLevel += (Number(liveObj.ilosc) || 0) * jnTotNetto;
                                            modifiedTransaprentAdnotationDescp = "".concat(liveObj.opis || "", " | [WYCENA WSK. HURT RMS/B2B: R:").concat(fetchedAgentBreak.R_KosztNetto || 0, "z\u0142 / M:").concat(fetchedAgentBreak.M_KosztHurtowyNetto || 0, "z\u0142 / S:").concat(fetchedAgentBreak.S_KosztSprzetuNetto || 0, "z\u0142 | Z:(Goo Search Baza -> ").concat(fetchedAgentBreak.bazaCennikowZrodla, ")].");
                                            globalBatch.update(itemDBCache.ref, {
                                                cenaJed: jnTotNetto,
                                                opis: modifiedTransaprentAdnotationDescp,
                                                confidence: "HIGH",
                                                sourceTrack: "".concat(liveObj.sourceTrack || "Z narzuta B2B / Bazy", " \uD83D\uDCB0 Pienied\u017Ae B2B Agent Google...")
                                            });
                                            pricedItemsCount++;
                                        }
                                        else {
                                            console.log("[BROKER R-M-S \uD83D\uDCB0] Uwagowy Skip W\u0119z\u0142a: ".concat(itemDBCache.id, " zgubi\u0142 Czystosc Od\u0142amu Modelowgo AI! Po wstawk\u0119 narzut bedzies z zeronem netto PLN . ."));
                                        }
                                    }
                                    console.log("[BROKER R-M-S \uD83D\uDCB0] Aktualizacja G\u0142\u00F3wnej Kartoteki Sekcj u Costach... ".concat(calculatedTotalValueOnEstimatorDBLevel.toFixed(2), " Sum ... !"));
                                    // Wyceny spalone narzucona flaga Zmiana Tla GUI frontedn - Zdjecia Statusu z Peding .. "Oznaczony Sekcje Pod Cena- Rzecz!" 
                                    globalBatch.update(sectionDoc.ref, {
                                        totalValue: calculatedTotalValueOnEstimatorDBLevel,
                                        status: "PRICED", // Odbębnij - Zaprezentowane do Przerwania Bicia Mozgiemu! DLA GUI wysła - Cena !   
                                        updatedAt: new Date()
                                    });
                                    console.log("[BROKER R-M-S \uD83D\uDCB0] ... Czeka na podjecie nast\u0119pn. sekcje .");
                                    return [2 /*return*/];
                            }
                        });
                    };
                    _i = 0, _a = sectionsSnap.docs;
                    _d.label = 8;
                case 8:
                    if (!(_i < _a.length)) return [3 /*break*/, 11];
                    sectionDoc = _a[_i];
                    return [5 /*yield**/, _loop_1(sectionDoc)];
                case 9:
                    _d.sent();
                    _d.label = 10;
                case 10:
                    _i++;
                    return [3 /*break*/, 8];
                case 11:
                    console.log("[BROKER R-M-S \uD83D\uDCB0]  Przykr\u0119cam nakr\u0119tki - Wpisuja globalBatch uderzy ze statystymi . Zuzy\u0142em Pule! . ... . ");
                    globalBatch.update(taskRef, {
                        status: "DONE",
                        rawResult: { "wynikTrans": "Transkrybcja Uporczywych z Hurt M/S/R Włozonych - Pomysłowych", pricedOutQuant: pricedItemsCount },
                        processedByBrain: false,
                        costTokens: totalTokensUsed,
                        updatedAt: new Date()
                    });
                    costToDBStore = (totalTokensUsed / 1000) * 0.000015;
                    globalBatch.update(admin_1.adminDb.collection("tenders").doc(tenderId), { "budgetGuard.currentCostUSD": firestore_1.FieldValue.increment(costToDBStore) });
                    return [4 /*yield*/, globalBatch.commit()];
                case 12:
                    _d.sent();
                    isSuccess = true;
                    console.log("[BROKER R-M-S \uD83D\uDCB0] Finisz R\u0119czy. Szypni\u0119\u0107ie na GIE\u0141DZIE (w chmurce udanych Z\u0142)... z wciagnieciu ");
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, billedItemZ: pricedItemsCount })];
                case 13:
                    errx_1 = _d.sent();
                    console.error("[BROKER R-M-S 💰] ❌ Brak funduszy  u radosci - Pytania Krytyczne Usterka: Bęad:", errx_1);
                    if (!(tenderId && taskId)) return [3 /*break*/, 15];
                    return [4 /*yield*/, admin_1.adminDb.collection("tenders/".concat(tenderId, "/tasks")).doc(taskId).update({
                            status: "ERROR", rawResult: { error: errx_1.message }, processedByBrain: false, updatedAt: new Date()
                        }).catch(function () { })];
                case 14:
                    _d.sent();
                    _d.label = 15;
                case 15: return [2 /*return*/, server_1.NextResponse.json({ error: errx_1.message }, { status: 500 })];
                case 16:
                    if (tenderId && taskId) {
                        localOrigin = "http://localhost:".concat(process.env.PORT || "3000");
                        fetch("".concat(localOrigin, "/api/kosztorysant/glowny-kosztorysant"), {
                            method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ tenderId: tenderId, trigger: isSuccess ? "TASK_COMPLETED_".concat(taskId) : "TASK_FAILED_".concat(taskId) })
                        }).catch(function () { });
                    }
                    return [7 /*endfinally*/];
                case 17: return [2 /*return*/];
            }
        });
    });
}
