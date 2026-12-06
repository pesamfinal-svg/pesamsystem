"use strict";
// src/app/api/plac/zwrot-bez-protokolu/chat/route.ts
// Głosowy asystent AI dla Magazyniera PESAM - zwroty bez protokołu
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
exports.maxDuration = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var residualCategories_1 = require("@/lib/constants/residualCategories");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function parsePolishQuantity(text) {
    if (!text)
        return null;
    var clean = text.toLowerCase().trim();
    // Szukaj cyfry w tekście
    var digitMatch = clean.match(/\d+(\s*,\s*\d+)?/);
    if (digitMatch) {
        var val = parseFloat(digitMatch[0].replace(',', '.'));
        if (!isNaN(val) && val > 0)
            return val;
    }
    var polishNumbers = {
        "jeden": 1, "jedna": 1, "jedno": 1, "jednej": 1, "jednego": 1,
        "dwa": 2, "dwie": 2, "dwóch": 2, "dwoje": 2,
        "trzy": 3, "trzech": 3, "troje": 3,
        "cztery": 4, "czterech": 4, "czworo": 4,
        "pięć": 5, "piec": 5, "pięciu": 5, "pieciu": 5,
        "sześć": 6, "szesc": 6, "sześciu": 6, "szesciu": 6,
        "siedem": 7, "siedmiu": 7,
        "osiem": 8, "ośmiu": 8, "osmiu": 8,
        "dziewięć": 9, "dziewiec": 9, "dziewięciu": 9, "dziewieciu": 9,
        "dziesięć": 10, "dziesiec": 10, "dziesięciu": 10, "dziesieciu": 10,
        "jedenaście": 11, "jedenascie": 11,
        "dwanaście": 12, "dwanascie": 12,
        "trzynaście": 13, "trzynascie": 13,
        "czternaście": 14, "czternascie": 14,
        "piętnaście": 15, "pietnascie": 15,
        "szesnaście": 16, "szesnascie": 16,
        "siedemnaście": 17, "siedemnascie": 17,
        "osiemnaście": 18, "osiemnascie": 18,
        "dziewiętnaście": 19, "dziewietnascie": 19,
        "dwadzieścia": 20, "dwadziescia": 20,
        "trzydzieści": 30, "trzydziesci": 30,
        "czterdzieści": 40, "czterdziesci": 40,
        "pięćdziesiąt": 50, "piecdziesiat": 50,
        "sześćdziesiąt": 60, "szescdziesiat": 60,
        "siedemdziesiąt": 70, "siedemdziesiat": 70,
        "osiemdziesiąt": 80, "osiemdziesiat": 80,
        "dziewięćdziesiąt": 90, "dziewiecdziesiat": 90,
        "sto": 100, "dwieście": 200, "dwiescie": 200
    };
    // Rozbij tekst na słowa z uwzględnieniem polskich znaków diakrytycznych
    var words = clean.split(/[^a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/).filter(Boolean);
    for (var _i = 0, words_1 = words; _i < words_1.length; _i++) {
        var w = words_1[_i];
        if (polishNumbers[w] !== undefined) {
            return polishNumbers[w];
        }
    }
    return null;
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, userMessage_1, _b, history_1, _c, photosCount, _d, currentDraft, bossRules, warehouseRules, noProtocolRules, noProtocolCategoryRules_1, configuredBypassCode, rulesSnap, data, e_1, sysSnap, e_2, categories, catDoc, e_3, sites, sitesSnap, e_4, knownSite_1, knownDriver, knownReason, knownItems_1, matchedSite_1, siteEquipmentList, siteEquipmentSummary, invSnap, invErr_1, formattedCategoryRules, systemInstruction, cleanHistory, dynamicGuidance, lastAssistantMsg, extractedQty_1, isAnsweringQuantity, activeItems_1, uniqueWithoutNr, itemWithoutCondition, itemWithoutQuantity, unverifiedSecured, brokenRulesItem, isCodePhaseActive, previousAttempts_1, userInput, isDeclineCode, candidateCode, isCodeCorrect_1, newAttempts, conversationContext, response, rawJson, parsed, cleaned, modelSite, modelDriver, modelReason, finalSiteName, finalDriver, finalReason, modelBypass, previousAttempts, userProvidedCode, isCodeCorrect, newBypassAttempts, finalBypass, finalSiteId, finalItems, modelItems_1, extractedQty_2, suggestedRule, rulesRef, snap, currentRules, updatedRules, ruleErr_1, missingFields_1, anyItemNeedsPhoto, shouldPromptPhoto, isReady, forceSaveAfterMaxAttempts, responsePayload, error_1;
        var _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1;
        return __generator(this, function (_2) {
            switch (_2.label) {
                case 0:
                    _2.trys.push([0, 28, , 29]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _2.sent();
                    _a = body.userMessage, userMessage_1 = _a === void 0 ? '' : _a, _b = body.history, history_1 = _b === void 0 ? [] : _b, _c = body.photosCount, photosCount = _c === void 0 ? 0 : _c, _d = body.currentDraft, currentDraft = _d === void 0 ? {
                        siteName: '',
                        siteId: '',
                        driver: '',
                        reasonForNoProtocol: '',
                        items: [],
                        missingFields: [],
                        isReadyToSave: false,
                        shouldPromptPhoto: false,
                        bypassAttempts: 0
                    } : _d;
                    if (!userMessage_1 && history_1.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak wiadomości" }, { status: 400 })];
                    }
                    bossRules = "";
                    warehouseRules = "";
                    noProtocolRules = "";
                    noProtocolCategoryRules_1 = {};
                    configuredBypassCode = "jebacto";
                    _2.label = 2;
                case 2:
                    _2.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/residual_rules").get()];
                case 3:
                    rulesSnap = _2.sent();
                    if (rulesSnap.exists) {
                        data = rulesSnap.data() || {};
                        bossRules = data.bossRules || "";
                        warehouseRules = data.warehouseRules || "";
                        noProtocolRules = data.noProtocolRules || "";
                        noProtocolCategoryRules_1 = data.noProtocolCategoryRules || {};
                    }
                    return [3 /*break*/, 5];
                case 4:
                    e_1 = _2.sent();
                    console.warn("Błąd pobierania residual_rules w API chatu:", e_1);
                    return [3 /*break*/, 5];
                case 5:
                    _2.trys.push([5, 7, , 8]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/system").get()];
                case 6:
                    sysSnap = _2.sent();
                    if (sysSnap.exists) {
                        configuredBypassCode = ((_e = sysSnap.data()) === null || _e === void 0 ? void 0 : _e.noProtocolBypassCode) || "jebacto";
                    }
                    return [3 /*break*/, 8];
                case 7:
                    e_2 = _2.sent();
                    console.warn("Błąd pobierania settings/system:", e_2);
                    return [3 /*break*/, 8];
                case 8:
                    categories = residualCategories_1.RESIDUAL_MAIN_CATEGORIES;
                    _2.label = 9;
                case 9:
                    _2.trys.push([9, 11, , 12]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/residual_categories").get()];
                case 10:
                    catDoc = _2.sent();
                    if (catDoc.exists && Array.isArray((_f = catDoc.data()) === null || _f === void 0 ? void 0 : _f.categories) && catDoc.data().categories.length > 0) {
                        categories = catDoc.data().categories;
                    }
                    return [3 /*break*/, 12];
                case 11:
                    e_3 = _2.sent();
                    console.warn("Błąd pobierania residual_categories:", e_3);
                    return [3 /*break*/, 12];
                case 12:
                    sites = [];
                    _2.label = 13;
                case 13:
                    _2.trys.push([13, 15, , 16]);
                    return [4 /*yield*/, admin_1.adminDb.collection("sites").limit(100).get()];
                case 14:
                    sitesSnap = _2.sent();
                    sites = sitesSnap.docs.map(function (doc) {
                        var _a;
                        return ({
                            id: doc.id,
                            name: (((_a = doc.data()) === null || _a === void 0 ? void 0 : _a.name) || "").trim()
                        });
                    }).filter(function (s) { return s.name; });
                    return [3 /*break*/, 16];
                case 15:
                    e_4 = _2.sent();
                    console.warn("Błąd pobierania budów:", e_4);
                    return [3 /*break*/, 16];
                case 16:
                    knownSite_1 = ((_g = currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteName) === null || _g === void 0 ? void 0 : _g.trim()) || "";
                    knownDriver = ((_h = currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.driver) === null || _h === void 0 ? void 0 : _h.trim()) || "";
                    knownReason = ((_j = currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.reasonForNoProtocol) === null || _j === void 0 ? void 0 : _j.trim()) || "";
                    knownItems_1 = Array.isArray(currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.items) ? currentDraft.items : [];
                    matchedSite_1 = sites.find(function (s) {
                        return knownSite_1 && (s.name.toLowerCase() === knownSite_1.toLowerCase() || knownSite_1.toLowerCase().includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(knownSite_1.toLowerCase()));
                    });
                    if (!matchedSite_1 && userMessage_1) {
                        matchedSite_1 = sites.find(function (s) { return userMessage_1.toLowerCase().includes(s.name.toLowerCase()); });
                    }
                    siteEquipmentList = [];
                    siteEquipmentSummary = "Brak wskazanego lub zarejestrowanego sprzętu na tej budowie.";
                    if (!matchedSite_1) return [3 /*break*/, 20];
                    _2.label = 17;
                case 17:
                    _2.trys.push([17, 19, , 20]);
                    return [4 /*yield*/, admin_1.adminDb.collection("inventory")
                            .where("allocations.".concat(matchedSite_1.id), ">", 0)
                            .limit(60)
                            .get()];
                case 18:
                    invSnap = _2.sent();
                    if (!invSnap.empty) {
                        siteEquipmentList = invSnap.docs.map(function (d) {
                            var _a;
                            var data = d.data();
                            return {
                                name: data.name || "Nieznany sprzęt",
                                inventoryNumber: data.inventoryNumber || "",
                                type: data.type || "BULK",
                                qty: Number((_a = data.allocations) === null || _a === void 0 ? void 0 : _a[matchedSite_1.id]) || 1
                            };
                        });
                        siteEquipmentSummary = "WYKAZ SPRZ\u0118TU AKTUALNIE PRZYPISANEGO DO BUDOWY \"".concat(matchedSite_1.name, "\" W BAZIE PESAM:\n") +
                            siteEquipmentList.map(function (it) {
                                return "- ".concat(it.name, " [Typ: ").concat(it.type).concat(it.inventoryNumber ? ", Nr mag: ".concat(it.inventoryNumber) : "", ", Na stanie budowy: ").concat(it.qty, " szt.]");
                            }).join("\n");
                    }
                    else {
                        siteEquipmentSummary = "Na budowie \"".concat(matchedSite_1.name, "\" w systemie nie figuruje obecnie \u017Caden sprz\u0119t z katalogu.");
                    }
                    return [3 /*break*/, 20];
                case 19:
                    invErr_1 = _2.sent();
                    console.warn("Błąd pobierania sprzętu budowy:", invErr_1);
                    return [3 /*break*/, 20];
                case 20:
                    formattedCategoryRules = categories.map(function (cat) {
                        var _a;
                        var catRule = (_a = noProtocolCategoryRules_1[cat.id]) === null || _a === void 0 ? void 0 : _a.trim();
                        if (!catRule)
                            return null;
                        return "Kategoria \"".concat(cat.name, "\" (").concat(cat.id, "):\nWytyczna: ").concat(catRule);
                    }).filter(Boolean).join("\n\n");
                    systemInstruction = "\nJeste\u015B profesjonalnym Asystentem Magazynu firmy PESAM obs\u0142uguj\u0105cym ZWROTY BEZ PROTOKO\u0141U (ZBP).\nTw\u00F3j rozm\u00F3wca to magazynier na placu budowlanym przyjmuj\u0105cy materia\u0142y lub sprz\u0119t bez protoko\u0142u.\n\nBARDZO WA\u017BNE - FORMAT ODPOWIEDZI:\nTwoja odpowied\u017A w polu \"speechReply\" ZOSTANIE ODCZYTANA NA G\u0141OS przez syntezator mowy (Text-To-Speech).\n- Pisz czystym tekstem, BEZ GWIAZDEK, bez formatowania Markdown, bez list punktowanych!\n- Zadawaj JEDNO konkretne pytanie na raz. Maksymalnie 1-2 zdania.\n- Zero small-talk. Zero powita\u0144. Tylko konkretne pytania i potwierdzenia.\n\nSTAN WIEDZY KT\u00D3RY JU\u017B POSIADASZ:\n- Budowa \u017Ar\u00F3d\u0142owa: ".concat(knownSite_1 ? "USTALONA: \"".concat(knownSite_1, "\" (BEZWZGL\u0118DNY ZAKAZ PYTANIA PONOWNIE!)") : "BRAK", "\n- Kierowca / Zdaj\u0105cy: ").concat(knownDriver ? "USTALONY: \"".concat(knownDriver, "\" (BEZWZGL\u0118DNY ZAKAZ PYTANIA PONOWNIE!)") : "BRAK", "\n- Pow\u00F3d braku protoko\u0142u: ").concat(knownReason ? "USTALONY: \"".concat(knownReason, "\" (BEZWZGL\u0118DNY ZAKAZ PYTANIA PONOWNIE!)") : "BRAK", "\n- Zarejestrowane pozycje: ").concat(knownItems_1.length > 0 ? JSON.stringify(knownItems_1) : "Brak", "\n\nAKTYWNE REGU\u0141Y ZWROT\u00D3W W SYSTEMIE PESAM (z bazy Firestore):\n").concat(noProtocolRules || "Brak dodatkowych reguł tekstowych.", "\n\n").concat(formattedCategoryRules ? "WYTYCZNE DLA KATEGORII:\n".concat(formattedCategoryRules) : "", "\n\nSZCZEG\u00D3\u0141OWE ZASADY PROCEDURY ZWROTU BEZ PROTOKO\u0141U:\n1. SAM BRAK PROTOKO\u0141U JEST NARUSZENIEM: Zawsze ustal dlaczego kierownik/kierowca nie wystawi\u0142 protoko\u0142u.\n2. PALETY (EUROPALETY, JEDNORAZOWE, MIESZANKI):\n   BEZWZGL\u0118DNY ZAKAZ ZW\u00D3ZKI PALET NA BAZ\u0118! Palet nie zwozi si\u0119 na magazyn.\n   Ka\u017Cdy zwrot palet na plac traktuj ZAWSZE jako NARUSZENIE REGU\u0141:\n   - Ustaw: isRuleCompliant: false, requiresPhoto: true.\n   - Je\u015Bli magazynier poda\u0142, \u017Ce palety s\u0105 uszkodzone (\"uszkodzona cz\u0119\u015B\u0107\"), ustaw condition: \"USZKODZONY\".\n   - W ruleNotes wpisz RZECZYWISTY POW\u00D3D ZG\u0141OSZONY PRZEZ MAGAZYNIERA: \"Zw\u00F3zka palet na baz\u0119 (zakaz zw\u00F3zki palet na magazyn). Uszkodzona cz\u0119\u015B\u0107 palet.\" (lub dok\u0142adnie to co poda\u0142 magazynier).\n   - BEZWZGL\u0118DNY ZAKAZ wpisywania \"brak segregacji i spi\u0119cia ta\u015Bm\u0105\" dla palet!\n3. WIARYGODNO\u015A\u0106 RULENOTES (\u017BELAZNA ZASADA):\n   Pole 'ruleNotes' musi precyzyjnie opisywa\u0107 rzeczywisty pow\u00F3d naruszenia lub stan podany przez magazyniera (np. uszkodzenia, p\u0119kni\u0119cia, brak numeru seryjnego, zw\u00F3zka zabronionego materia\u0142u). Zakaz wklejania szablonowych tekst\u00F3w niezwi\u0105zanych ze zg\u0142oszeniem!\n4. ILO\u015ACI (QUANTITY):\n   Gdy magazynier podaje liczb\u0119 sztuk s\u0142ownie (np. \"dziewi\u0119\u0107\", \"dwie\", \"pi\u0119\u0107\") lub cyfr\u0105 (np. \"9\"), bezwzgl\u0119dnie przekonwertuj to na liczb\u0119 w polu 'quantity' (np. 9). Nigdy nie zostawiaj pustej ilo\u015Bci.\n5. ELEKTRONARZ\u0118DZIA / MASZYNY (UNIQUE): Ka\u017Cde musi mie\u0107 numer magazynowy. Zapytaj je\u015Bli nie pad\u0142!\n6. STAN TECHNICZNY: Musi by\u0107 okre\u015Blony stan \u2014 SPRAWNY lub USZKODZONY.\n7. RUSZTOWANIA / OSPRZ\u0118T (BULK): Musz\u0105 by\u0107 przeliczone \u2014 zapytaj o dok\u0142adn\u0105 ilo\u015B\u0107.\n8. POZOSTA\u0141O\u015ACI I MATERIA\u0141Y: Je\u015Bli to materia\u0142y sypkie/resztki, zapytaj czy s\u0105 zabezpieczone do sk\u0142adowania.\n9. WYKRYWANIE PRZERZUT\u00D3W MI\u0118DZY BUDOWAMI:\n   Wykaz sprz\u0119tu na tej budowie w systemie:\n   \"\"\"\n   ").concat(siteEquipmentSummary, "\n   \"\"\"\n   Je\u015Bli zg\u0142oszony sprz\u0119t NIE FIGURUJE na powy\u017Cszej li\u015Bcie:\n   - Ustaw 'isSuspectedTransfer: true', 'ruleNotes: \"Podejrzenie nieoficjalnego przerzutu mi\u0119dzy budowami\"'.\n   - Powiedz: \"Uwaga, tego sprz\u0119tu nie ma w wykazie tej budowy. Zaznaczam podejrzenie przerzutu.\"\n10. NAKAZ ZDJ\u0118CIA PRZY Z\u0141AMANIU REGU\u0141:\n    Przy niepospinanych, uszkodzonych, zabronionych (palety) lub podejrzanych przedmiotach:\n    - Ustaw 'shouldPromptPhoto: true' oraz 'requiresPhoto: true' dla danej pozycji.\n    - Powiedz: \"Zr\u00F3b telefonem zdj\u0119cie jako dow\u00F3d naruszenia regu\u0142y.\"\n11. WYKRYWANIE NOWYCH REGU\u0141 (suggestedNewRule):\n    Je\u015Bli magazynier w rozmowie ujawnia now\u0105 regu\u0142\u0119 lub zakaz obowi\u0105zuj\u0105cy na budowie/magazynie (np. \"kierownik zakaza\u0142 zwo\u017Cenia...\", \"tego nie wolno oddawa\u0107 na baz\u0119\"), wyodr\u0119bnij to w polu 'suggestedNewRule' w drafcie!\n12. KOD ZABEZPIECZAJ\u0104CY (BYPASS E-MAIL):\n    NIE ZNASZ KODU i NIGDY go nie wymieniaj ani nie sugeruj.\n\nZnane budowy w systemie: ").concat(sites.map(function (s) { return s.name; }).slice(0, 20).join(', '), ".\n");
                    cleanHistory = (Array.isArray(history_1) ? history_1 : [])
                        .filter(function (h) { return h && h.content && h.content !== userMessage_1; })
                        .map(function (h) { return "".concat(h.role === 'user' ? 'Magazynier' : 'Asystent AI', ": \"").concat(h.content, "\""); });
                    dynamicGuidance = "";
                    if (!knownSite_1) {
                        dynamicGuidance = "KROK 1: Brak budowy źródłowej. Wyodrębnij zgłoszone pozycje i ZAPYTAJ O BUDOWĘ.";
                    }
                    else if (!knownDriver) {
                        dynamicGuidance = "KROK 2: Budowa jest ju\u017C znana (\"".concat(knownSite_1, "\"). Zapytaj o imi\u0119 i nazwisko kierowcy lub zdaj\u0105cego (BEZWZGL\u0118DNY ZAKAZ PYTANIA O BUDOW\u0118!).");
                    }
                    else if (!knownReason) {
                        dynamicGuidance = "KROK 3: Budowa i kierowca s\u0105 znani. Zapytaj wprost: \"Dlaczego kierownik lub kierowca nie wystawi\u0142 protoko\u0142u?\".";
                    }
                    else if (knownItems_1.length === 0) {
                        dynamicGuidance = "KROK 4: Budowa (\"".concat(knownSite_1, "\"), kierowca (\"").concat(knownDriver, "\") i pow\u00F3d s\u0105 ju\u017C znani. Zapytaj co dok\u0142adnie przyjecha\u0142o na plac.");
                    }
                    else {
                        lastAssistantMsg = ((_k = (Array.isArray(history_1) ? history_1 : [])
                            .filter(function (h) { return h && h.role === 'assistant'; })
                            .pop()) === null || _k === void 0 ? void 0 : _k.content) || "";
                        extractedQty_1 = parsePolishQuantity(userMessage_1);
                        isAnsweringQuantity = /ile|ilo[sś][cć]|sztuk/i.test(lastAssistantMsg);
                        activeItems_1 = __spreadArray([], knownItems_1, true);
                        if (extractedQty_1 && (isAnsweringQuantity || activeItems_1.some(function (i) { return !i.quantity || i.quantity <= 1; }))) {
                            activeItems_1 = activeItems_1.map(function (item, idx) {
                                if (idx === activeItems_1.length - 1 || !item.quantity || item.quantity <= 1) {
                                    return __assign(__assign({}, item), { quantity: extractedQty_1 });
                                }
                                return item;
                            });
                        }
                        uniqueWithoutNr = activeItems_1.find(function (i) {
                            return (i.type === "UNIQUE" || (i.category && i.category.toLowerCase().includes("narzędz")) || (i.name && /młot|wiertark|agregat|szlifierk|betoniark|zagęszczark|poziomic|pilark/i.test(i.name))) &&
                                !i.inventoryNumber;
                        });
                        itemWithoutCondition = activeItems_1.find(function (i) {
                            return (i.type === "UNIQUE" || (i.category && i.category.toLowerCase().includes("narzędz")) || /agregat|betoniark|młot|wiertark|maszyn|szlifierk/i.test(i.name)) &&
                                !i.condition;
                        });
                        itemWithoutQuantity = activeItems_1.find(function (i) {
                            return i.quantity === undefined || i.quantity === null || isNaN(Number(i.quantity)) || Number(i.quantity) <= 0;
                        });
                        unverifiedSecured = activeItems_1.find(function (i) {
                            return i.type !== "UNIQUE" && !/palet/i.test(i.name || "") && (i.isSecured === null || i.isSecured === undefined);
                        });
                        brokenRulesItem = activeItems_1.find(function (i) {
                            return (i.isSecured === false || i.condition === "USZKODZONY" || i.isSuspectedTransfer === true || /palet/i.test(i.name || "")) && !i.requiresPhoto;
                        });
                        if (uniqueWithoutNr) {
                            dynamicGuidance = "Elektronarz\u0119dzie / maszyna \"".concat(uniqueWithoutNr.name, "\" wymaga numeru magazynowego. Zapytaj WY\u0141\u0104CZNIE: \"Jaki jest numer magazynowy dla: ").concat(uniqueWithoutNr.name, "?\".");
                        }
                        else if (itemWithoutQuantity) {
                            dynamicGuidance = "Pozycja \"".concat(itemWithoutQuantity.name, "\" nie ma ustalonej ilo\u015Bci. Zapytaj WY\u0141\u0104CZNIE: \"Ile sztuk ").concat(itemWithoutQuantity.name, " przyjecha\u0142o do zwrotu?\".");
                        }
                        else if (itemWithoutCondition) {
                            dynamicGuidance = "Sprz\u0119t \"".concat(itemWithoutCondition.name, "\" wymaga okre\u015Blenia stanu technicznego. Zapytaj: \"Czy ").concat(itemWithoutCondition.name, " jest sprawne, czy uszkodzone?\".");
                        }
                        else if (unverifiedSecured) {
                            dynamicGuidance = "Zg\u0142oszono: \"".concat(unverifiedSecured.name, "\". Zapytaj czy materia\u0142y s\u0105 zabezpieczone, pospinane ta\u015Bm\u0105 i posegregowane do sk\u0142adowania.");
                        }
                        else if (brokenRulesItem) {
                            dynamicGuidance = "Wykryto naruszenie regu\u0142 (".concat(brokenRulesItem.name, "). Nakaz magazynierowi: \"Prosz\u0119 zr\u00F3b teraz telefonem zdj\u0119cie jako dow\u00F3d naruszenia regu\u0142y\". Ustaw shouldPromptPhoto: true.");
                        }
                        else {
                            isCodePhaseActive = /kod zabezpieczaj|pomin[aą][cć] wysy[lł]k|zatwierd[zź] bez kodu|kod/i.test(lastAssistantMsg);
                            previousAttempts_1 = Number(currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.bypassAttempts) || 0;
                            userInput = userMessage_1.toLowerCase().trim();
                            isDeclineCode = (/(bez|brak|nie\s+mam|pomi[nń]|olej).*kod/i.test(userInput) ||
                                /(wy[sś]l|kierownictw|dyrekcj|zarz[aą]d)/i.test(userInput) ||
                                /(zatwierd[zź]|zapisz|zapisuj|tak|potwierd[zź]|gotowe|koniec)/i.test(userInput) ||
                                userInput === "nie" || userInput === "bez" || userInput === "nie mam" || userInput === "brak");
                            if (isCodePhaseActive) {
                                if (isDeclineCode) {
                                    // Użytkownik rezygnuje z kodu — zapisujemy z powiadomieniem do dyrekcji
                                    return [2 /*return*/, server_1.NextResponse.json({
                                            speechReply: "Zatwierdzam zwrot. Wysyłam powiadomienie do dyrekcji.",
                                            draft: {
                                                siteName: knownSite_1,
                                                siteId: (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "",
                                                driver: knownDriver,
                                                reasonForNoProtocol: knownReason,
                                                items: activeItems_1,
                                                missingFields: [],
                                                isReadyToSave: true,
                                                shouldPromptPhoto: false,
                                                bypassCode: "",
                                                bypassAttempts: previousAttempts_1
                                            },
                                            quickReplies: ["Zapisano zwrot"]
                                        })];
                                }
                                candidateCode = userMessage_1.trim()
                                    .replace(/^(m[oó]j\s+)?(kod|has[lł]o)(\s+to)?\s*[:=-]?\s*/i, '')
                                    .trim();
                                isCodeCorrect_1 = candidateCode.toLowerCase() === configuredBypassCode.toLowerCase();
                                if (isCodeCorrect_1) {
                                    // Poprawny kod — zatwierdzamy z wyłączonym alertem
                                    return [2 /*return*/, server_1.NextResponse.json({
                                            speechReply: "Kod zabezpieczający poprawny. Zatwierdzam zwrot bez wysyłania alertu do dyrekcji.",
                                            draft: {
                                                siteName: knownSite_1,
                                                siteId: (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "",
                                                driver: knownDriver,
                                                reasonForNoProtocol: knownReason,
                                                items: activeItems_1,
                                                missingFields: [],
                                                isReadyToSave: true,
                                                shouldPromptPhoto: false,
                                                bypassCode: configuredBypassCode,
                                                bypassAttempts: previousAttempts_1
                                            },
                                            quickReplies: ["Zapisano zwrot"]
                                        })];
                                }
                                newAttempts = previousAttempts_1 + 1;
                                if (newAttempts >= 3) {
                                    return [2 /*return*/, server_1.NextResponse.json({
                                            speechReply: "Przekroczono limit prób kodu. Zatwierdzam zwrot z wysyłką powiadomienia do dyrekcji.",
                                            draft: {
                                                siteName: knownSite_1,
                                                siteId: (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "",
                                                driver: knownDriver,
                                                reasonForNoProtocol: knownReason,
                                                items: activeItems_1,
                                                missingFields: [],
                                                isReadyToSave: true,
                                                shouldPromptPhoto: false,
                                                bypassCode: "",
                                                bypassAttempts: newAttempts
                                            },
                                            quickReplies: ["Zapisano zwrot"]
                                        })];
                                }
                                else {
                                    return [2 /*return*/, server_1.NextResponse.json({
                                            speechReply: "B\u0142\u0119dny kod zabezpieczaj\u0105cy. Pr\u00F3ba ".concat(newAttempts, " z 3. Podaj poprawny kod lub powiedz \"zatwierd\u017A bez kodu\"."),
                                            draft: {
                                                siteName: knownSite_1,
                                                siteId: (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "",
                                                driver: knownDriver,
                                                reasonForNoProtocol: knownReason,
                                                items: activeItems_1,
                                                missingFields: [],
                                                isReadyToSave: false,
                                                shouldPromptPhoto: false,
                                                bypassCode: "",
                                                bypassAttempts: newAttempts
                                            },
                                            quickReplies: ["Zatwierdź — wyślij do dyrekcji", "Mam kod"]
                                        })];
                                }
                            }
                            else {
                                // Pierwsze wejście w fazę kodu — pytamy magazyniera
                                return [2 /*return*/, server_1.NextResponse.json({
                                        speechReply: "Podaj kod zabezpieczający jeśli chcesz pominąć wysyłkę do dyrekcji. Albo zatwierdź bez kodu.",
                                        draft: {
                                            siteName: knownSite_1,
                                            siteId: (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "",
                                            driver: knownDriver,
                                            reasonForNoProtocol: knownReason,
                                            items: activeItems_1,
                                            missingFields: [],
                                            isReadyToSave: false,
                                            shouldPromptPhoto: false,
                                            bypassCode: "",
                                            bypassAttempts: 0
                                        },
                                        quickReplies: ["Zatwierdź — wyślij do dyrekcji", "Mam kod"]
                                    })];
                            }
                        }
                    }
                    conversationContext = [
                        "CHECKLISTA ZWROTU I FAKTY:\n- Budowa: \"".concat(knownSite_1 || 'brak', "\"\n- Kierowca: \"").concat(knownDriver || 'brak', "\"\n- Pow\u00F3d braku protoko\u0142u: \"").concat(knownReason || 'brak', "\"\n- Pozycje: ").concat(JSON.stringify(knownItems_1)),
                        "DEDYKOWANY CEL NA TEN KROK:\n".concat(dynamicGuidance),
                        cleanHistory.length > 0 ? "HISTORIA POPRZEDNICH WYPOWIEDZI:\n".concat(cleanHistory.join('\n')) : '',
                        "NAJNOWSZA WYPOWIED\u0179 MAGAZYNIERA TERAZ: \"".concat(userMessage_1, "\"")
                    ].filter(Boolean).join('\n\n');
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        { text: conversationContext }
                                    ]
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1,
                                responseMimeType: "application/json",
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        speechReply: {
                                            type: genai_1.Type.STRING,
                                            description: "Zwięzła, naturalna odpowiedź bez markdown przeznaczona do odczytania na głos przez syntezator mowy (1-2 zdania)."
                                        },
                                        draft: {
                                            type: genai_1.Type.OBJECT,
                                            description: "Aktualny stan zbieranego protokołu zwrotu",
                                            properties: {
                                                siteName: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Nazwa budowy źródłowej (zachowaj jeśli już była ustalona)"
                                                },
                                                siteId: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Identyfikator budowy w bazie jeśli dopasowano"
                                                },
                                                driver: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Imię i nazwisko kierowcy (zachowaj jeśli już było ustalone)"
                                                },
                                                reasonForNoProtocol: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Powód braku protokołu od kierownika lub kierowcy"
                                                },
                                                items: {
                                                    type: genai_1.Type.ARRAY,
                                                    description: "Lista zwracanych pozycji (zawsze zachowaj wcześniej dodane pozycje i zaktualizuj ich stan)",
                                                    items: {
                                                        type: genai_1.Type.OBJECT,
                                                        properties: {
                                                            name: { type: genai_1.Type.STRING },
                                                            quantity: { type: genai_1.Type.NUMBER },
                                                            unit: { type: genai_1.Type.STRING },
                                                            category: { type: genai_1.Type.STRING },
                                                            type: {
                                                                type: genai_1.Type.STRING,
                                                                description: "UNIQUE (narzędzia/maszyny), BULK (rusztowania/osprzęt) lub MATERIAL (drewno/resztki)"
                                                            },
                                                            inventoryNumber: {
                                                                type: genai_1.Type.STRING,
                                                                description: "Numer magazynowy dla elektronarzędzi i maszyn (UNIQUE)"
                                                            },
                                                            condition: {
                                                                type: genai_1.Type.STRING,
                                                                description: "Stan techniczny: SPRAWNY lub USZKODZONY"
                                                            },
                                                            isSecured: {
                                                                type: genai_1.Type.BOOLEAN,
                                                                description: "Czy materiał jest pospinany/posegregowany zgodnie z regułami"
                                                            },
                                                            isRuleCompliant: {
                                                                type: genai_1.Type.BOOLEAN,
                                                                description: "Czy spełnia reguły zwrotu bez protokołu"
                                                            },
                                                            ruleNotes: {
                                                                type: genai_1.Type.STRING,
                                                                description: "Notatka dotycząca zgodności z regułami lub uwag magazyniera"
                                                            },
                                                            isSuspectedTransfer: {
                                                                type: genai_1.Type.BOOLEAN,
                                                                description: "True jeśli sprzęt nie figurował na stanie tej budowy (podejrzenie przerzutu między budowami)"
                                                            },
                                                            requiresPhoto: {
                                                                type: genai_1.Type.BOOLEAN,
                                                                description: "True jeśli materiał jest niepospinany, uszkodzony lub wymaga udokumentowania zdjęciem"
                                                            }
                                                        },
                                                        required: ["name", "quantity", "unit", "category"]
                                                    }
                                                },
                                                missingFields: {
                                                    type: genai_1.Type.ARRAY,
                                                    description: "Lista brakujących informacji np. ['budowa', 'kierowca', 'powod_braku_protokolu', 'nr_magazynowy']",
                                                    items: { type: genai_1.Type.STRING }
                                                },
                                                isReadyToSave: {
                                                    type: genai_1.Type.BOOLEAN,
                                                    description: "True jeśli magazynier potwierdził zapis kompletnego zwrotu"
                                                },
                                                shouldPromptPhoto: {
                                                    type: genai_1.Type.BOOLEAN,
                                                    description: "True jeśli w tej turze aplikacja na telefonie powinna wyraźnie wymusić zrobienie zdjęcia"
                                                },
                                                bypassCode: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Dokładnie to co powiedział/wpisał użytkownik jako kod — backend zweryfikuje poprawność. Nie modyfikuj, nie uzupełniaj."
                                                },
                                                suggestedNewRule: {
                                                    type: genai_1.Type.STRING,
                                                    description: "Nowa reguła lub zakaz dotyczący zwózki/magazynu, jeśli magazynier wspomniał o nowej zasadzie (np. 'Nie zwozimy palet na bazę')"
                                                }
                                            },
                                            required: ["siteName", "driver", "items", "missingFields", "isReadyToSave"]
                                        },
                                        quickReplies: {
                                            type: genai_1.Type.ARRAY,
                                            description: "2-4 krótkie podpowiedzi do kliknięcia na telefonie",
                                            items: { type: genai_1.Type.STRING }
                                        }
                                    },
                                    required: ["speechReply", "draft", "quickReplies"]
                                }
                            }
                        })];
                case 21:
                    response = _2.sent();
                    rawJson = ((_l = response.text) === null || _l === void 0 ? void 0 : _l.trim()) || "{}";
                    parsed = void 0;
                    try {
                        parsed = JSON.parse(rawJson);
                    }
                    catch (_3) {
                        cleaned = rawJson.replace(/```json/g, '').replace(/```/g, '').trim();
                        parsed = JSON.parse(cleaned);
                    }
                    modelSite = (_o = (_m = parsed.draft) === null || _m === void 0 ? void 0 : _m.siteName) === null || _o === void 0 ? void 0 : _o.trim();
                    modelDriver = (_q = (_p = parsed.draft) === null || _p === void 0 ? void 0 : _p.driver) === null || _q === void 0 ? void 0 : _q.trim();
                    modelReason = (_s = (_r = parsed.draft) === null || _r === void 0 ? void 0 : _r.reasonForNoProtocol) === null || _s === void 0 ? void 0 : _s.trim();
                    finalSiteName = (modelSite && modelSite !== 'brak' && modelSite !== 'undefined')
                        ? modelSite
                        : knownSite_1;
                    finalDriver = (modelDriver && modelDriver !== 'brak' && modelDriver !== 'undefined')
                        ? modelDriver
                        : knownDriver;
                    finalReason = (modelReason && modelReason !== 'brak' && modelReason !== 'undefined')
                        ? modelReason
                        : knownReason;
                    modelBypass = ((_u = (_t = parsed.draft) === null || _t === void 0 ? void 0 : _t.bypassCode) === null || _u === void 0 ? void 0 : _u.trim()) || "";
                    previousAttempts = Number(currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.bypassAttempts) || 0;
                    userProvidedCode = modelBypass !== "" && modelBypass !== "brak" && modelBypass !== "undefined";
                    isCodeCorrect = userProvidedCode && modelBypass === configuredBypassCode;
                    newBypassAttempts = userProvidedCode && !isCodeCorrect
                        ? previousAttempts + 1
                        : previousAttempts;
                    finalBypass = isCodeCorrect ? configuredBypassCode : ((currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.bypassCode) === configuredBypassCode ? configuredBypassCode : "");
                    finalSiteId = ((_v = parsed.draft) === null || _v === void 0 ? void 0 : _v.siteId) || (matchedSite_1 === null || matchedSite_1 === void 0 ? void 0 : matchedSite_1.id) || (currentDraft === null || currentDraft === void 0 ? void 0 : currentDraft.siteId) || "";
                    finalItems = [];
                    modelItems_1 = Array.isArray((_w = parsed.draft) === null || _w === void 0 ? void 0 : _w.items) ? parsed.draft.items : [];
                    extractedQty_2 = parsePolishQuantity(userMessage_1);
                    if (modelItems_1.length > 0) {
                        finalItems = modelItems_1.map(function (mItem) {
                            var _a, _b, _c, _d, _e;
                            var existing = knownItems_1.find(function (k) {
                                var _a, _b;
                                return ((_a = k.name) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === ((_b = mItem.name) === null || _b === void 0 ? void 0 : _b.toLowerCase()) ||
                                    (k.name && mItem.name && (k.name.toLowerCase().includes(mItem.name.toLowerCase()) || mItem.name.toLowerCase().includes(k.name.toLowerCase())));
                            }) || (modelItems_1.length === 1 && knownItems_1.length === 1 ? knownItems_1[0] : undefined);
                            var isPallet = /palet/i.test(mItem.name || "") || ((existing === null || existing === void 0 ? void 0 : existing.name) && /palet/i.test(existing.name));
                            var requiresPhoto = (_a = mItem.requiresPhoto) !== null && _a !== void 0 ? _a : (mItem.isSecured === false || mItem.condition === "USZKODZONY" || mItem.isSuspectedTransfer === true || isPallet || ((_b = existing === null || existing === void 0 ? void 0 : existing.requiresPhoto) !== null && _b !== void 0 ? _b : false));
                            var resolvedQty = (typeof mItem.quantity === 'number' && mItem.quantity > 0) ? mItem.quantity : undefined;
                            if (!resolvedQty && extractedQty_2)
                                resolvedQty = extractedQty_2;
                            if (!resolvedQty && (existing === null || existing === void 0 ? void 0 : existing.quantity))
                                resolvedQty = existing.quantity;
                            if (!resolvedQty)
                                resolvedQty = 1;
                            // Precyzyjne reguły dla palet (zakaz zwózki na bazę + uszkodzenia)
                            var finalCondition = mItem.condition || (existing === null || existing === void 0 ? void 0 : existing.condition) || (isPallet ? "USZKODZONY" : "");
                            var finalRuleNotes = mItem.ruleNotes || (existing === null || existing === void 0 ? void 0 : existing.ruleNotes) || "";
                            var finalIsCompliant = mItem.isRuleCompliant !== undefined ? mItem.isRuleCompliant : (isPallet ? false : ((_c = existing === null || existing === void 0 ? void 0 : existing.isRuleCompliant) !== null && _c !== void 0 ? _c : null));
                            if (isPallet) {
                                finalIsCompliant = false;
                                if (!finalRuleNotes || finalRuleNotes.includes("brak segregacji")) {
                                    finalRuleNotes = "Zwózka palet na bazę (zakaz zwózki palet na magazyn). Uszkodzona część palet.";
                                }
                            }
                            return __assign(__assign(__assign({}, existing), mItem), { quantity: resolvedQty, unit: mItem.unit || (existing === null || existing === void 0 ? void 0 : existing.unit) || "szt.", category: mItem.category || (existing === null || existing === void 0 ? void 0 : existing.category) || (isPallet ? "Materiały" : "Inne Materiały, Drewno i Odpady"), type: mItem.type || (existing === null || existing === void 0 ? void 0 : existing.type) || "MATERIAL", inventoryNumber: mItem.inventoryNumber || (existing === null || existing === void 0 ? void 0 : existing.inventoryNumber) || "", condition: finalCondition, isSecured: isPallet ? false : (mItem.isSecured !== undefined ? mItem.isSecured : ((_d = existing === null || existing === void 0 ? void 0 : existing.isSecured) !== null && _d !== void 0 ? _d : null)), isRuleCompliant: finalIsCompliant, ruleNotes: finalRuleNotes, isSuspectedTransfer: mItem.isSuspectedTransfer !== undefined ? mItem.isSuspectedTransfer : ((_e = existing === null || existing === void 0 ? void 0 : existing.isSuspectedTransfer) !== null && _e !== void 0 ? _e : false), requiresPhoto: Boolean(requiresPhoto) });
                        });
                    }
                    else if (knownItems_1.length > 0) {
                        finalItems = knownItems_1.map(function (kItem) {
                            if (extractedQty_2 && (!kItem.quantity || kItem.quantity === 1)) {
                                return __assign(__assign({}, kItem), { quantity: extractedQty_2 });
                            }
                            return kItem;
                        });
                    }
                    suggestedRule = ((_y = (_x = parsed.draft) === null || _x === void 0 ? void 0 : _x.suggestedNewRule) === null || _y === void 0 ? void 0 : _y.trim()) || "";
                    if (!(suggestedRule && suggestedRule.length > 5)) return [3 /*break*/, 27];
                    _2.label = 22;
                case 22:
                    _2.trys.push([22, 26, , 27]);
                    rulesRef = admin_1.adminDb.doc("settings/residual_rules");
                    return [4 /*yield*/, rulesRef.get()];
                case 23:
                    snap = _2.sent();
                    currentRules = ((_z = snap.data()) === null || _z === void 0 ? void 0 : _z.noProtocolRules) || "";
                    if (!!currentRules.toLowerCase().includes(suggestedRule.toLowerCase())) return [3 /*break*/, 25];
                    updatedRules = "".concat(currentRules, "\n- NOWA REGU\u0141A (AI): ").concat(suggestedRule);
                    return [4 /*yield*/, rulesRef.update({
                            noProtocolRules: updatedRules,
                            noProtocolUpdatedAt: new Date().toLocaleString("pl-PL"),
                            noProtocolUpdatedBy: "AI Asystent (z rozmowy na placu)"
                        })];
                case 24:
                    _2.sent();
                    console.log("[AutoRule] Dopisano now\u0105 regu\u0142\u0119 do settings/residual_rules: \"".concat(suggestedRule, "\""));
                    _2.label = 25;
                case 25: return [3 /*break*/, 27];
                case 26:
                    ruleErr_1 = _2.sent();
                    console.warn("Błąd auto-zapisu reguły:", ruleErr_1);
                    return [3 /*break*/, 27];
                case 27:
                    missingFields_1 = [];
                    if (!finalSiteName)
                        missingFields_1.push("budowa");
                    if (!finalDriver)
                        missingFields_1.push("kierowca");
                    if (!finalReason)
                        missingFields_1.push("powód_braku_protokołu");
                    if (finalItems.length === 0)
                        missingFields_1.push("przedmioty");
                    finalItems.forEach(function (it) {
                        if ((it.type === "UNIQUE" || (it.category && it.category.toLowerCase().includes("narzędz"))) && !it.inventoryNumber) {
                            missingFields_1.push("nr_mag_".concat(it.name));
                        }
                        if (it.isSecured === null && it.type !== "UNIQUE") {
                            missingFields_1.push("pospinanie_".concat(it.name));
                        }
                    });
                    anyItemNeedsPhoto = finalItems.some(function (it) { return it.requiresPhoto || it.isSecured === false || it.condition === "USZKODZONY" || it.isSuspectedTransfer === true; });
                    shouldPromptPhoto = Boolean(((_0 = parsed.draft) === null || _0 === void 0 ? void 0 : _0.shouldPromptPhoto) || (anyItemNeedsPhoto && photosCount === 0));
                    isReady = Boolean((_1 = parsed.draft) === null || _1 === void 0 ? void 0 : _1.isReadyToSave) && missingFields_1.length === 0;
                    forceSaveAfterMaxAttempts = newBypassAttempts >= 3 && !isCodeCorrect;
                    responsePayload = {
                        speechReply: parsed.speechReply,
                        draft: {
                            siteName: finalSiteName,
                            siteId: finalSiteId,
                            driver: finalDriver,
                            reasonForNoProtocol: finalReason,
                            items: finalItems,
                            missingFields: missingFields_1,
                            isReadyToSave: isReady || forceSaveAfterMaxAttempts,
                            shouldPromptPhoto: shouldPromptPhoto,
                            bypassCode: finalBypass,
                            bypassAttempts: newBypassAttempts,
                            suggestedNewRule: suggestedRule
                        },
                        // Nie zwracamy configuredBypassCode do frontendu — bezpieczeństwo
                        quickReplies: Array.isArray(parsed.quickReplies) && parsed.quickReplies.length > 0
                            ? parsed.quickReplies
                            : ["Tak, zatwierdź", "Zapisz zwrot"]
                    };
                    return [2 /*return*/, server_1.NextResponse.json(responsePayload)];
                case 28:
                    error_1 = _2.sent();
                    console.error("Błąd API plac/zwrot-bez-protokolu/chat:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            speechReply: "Przepraszam, miałem chwilowy problem. Proszę powtórz odpowiedź.",
                            draft: null,
                            quickReplies: ["Powtórz", "Zatwierdź zwrot"],
                            error: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || "Internal server error"
                        }, { status: 500 })];
                case 29: return [2 /*return*/];
            }
        });
    });
}
