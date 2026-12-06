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
exports.POST = POST;
// src/app/api/claims-ai-investigate/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global' // <-- Twój parametr lokalizacji
});
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var payload, inventoryName, inventoryNumber, siteName, messages, isInitial, warehouseNotes, declaredStatus, daysOnSite, role, purchaseDate, purchasePrice, modelName, clientMessages, targetRole, hasPhotosInHistory, systemInstruction, initialPrompt, contextTimeOnSite, warrantyRule, pDate, ageInYears, priceRule, contents, finalContents, response, rawText, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    payload = _a.sent();
                    inventoryName = payload.inventoryName, inventoryNumber = payload.inventoryNumber, siteName = payload.siteName, messages = payload.messages, isInitial = payload.isInitial, warehouseNotes = payload.warehouseNotes, declaredStatus = payload.declaredStatus, daysOnSite = payload.daysOnSite, role = payload.role, purchaseDate = payload.purchaseDate, purchasePrice = payload.purchasePrice;
                    modelName = 'gemini-3-flash-preview';
                    clientMessages = messages || [];
                    targetRole = role || "MAGAZYN";
                    hasPhotosInHistory = clientMessages.some(function (m) {
                        return m.content.toLowerCase().includes("[zdjęcia:") ||
                            m.content.toLowerCase().includes("[dołączono") ||
                            m.content.toLowerCase().includes("załączyłem zdjęcie");
                    });
                    systemInstruction = "";
                    initialPrompt = "";
                    // =========================================================================
                    // SCENARIUSZ A: ROZMÓWCĄ JEST KIEROWNIK BUDOWY (W Sądzie PESAM)
                    // =========================================================================
                    if (targetRole === "KIEROWNIK") {
                        contextTimeOnSite = "Brak dokładnych danych o czasie przebywania sprzętu na budowie.";
                        if (daysOnSite !== undefined && daysOnSite !== null) {
                            if (daysOnSite <= 3) {
                                contextTimeOnSite = "\u26A0\uFE0F ALARM: Sprz\u0119t by\u0142 na budowie tylko ".concat(daysOnSite, " dni przed awari\u0105! To mog\u0142o by\u0107 uszkodzenie transportowe lub wada fabryczna. Zapytaj, czy sprz\u0119t dzia\u0142a\u0142 w og\u00F3le po dostarczeniu na budow\u0119.");
                            }
                            else if (daysOnSite > 60) {
                                contextTimeOnSite = "\uD83D\uDCA1 INFO: Sprz\u0119t pracowa\u0142 na budowie bardzo d\u0142ugo (".concat(daysOnSite, " dni). Zapytaj o regularne czyszczenie, konserwacj\u0119 i czy przed awari\u0105 by\u0142y sygna\u0142y ostrzegawcze.");
                            }
                            else {
                                contextTimeOnSite = "Sprz\u0119t pracowa\u0142 na budowie przez typowy okres ".concat(daysOnSite, " dni.");
                            }
                        }
                        systemInstruction = "Jeste\u015B Asystentem CLS AI (Panel Analizy Szk\u00F3d) w firmie budowlanej PESAM. Twoim rozm\u00F3wc\u0105 jest KIEROWNIK BUDOWY, z kt\u00F3rego budowy \"".concat(siteName, "\" zjecha\u0142o uszkodzone urz\u0105dzenie \"").concat(inventoryName, "\" (Nr: ").concat(inventoryNumber || 'brak', ").\n    Twoje zadanie: przeprowadzi\u0107 dociekliwy, techniczny wywiad wyja\u015Bniaj\u0105cy okoliczno\u015Bci powstania usterki i wygenerowa\u0107 raport ko\u0144cowy z wyja\u015Bnieniami dla Dyrekcji.\n\n    ZASADY WYKORZYSTANIA GOOGLE SEARCH (INTERNETU) DO AUDYTU OSPRZ\u0118TU I EKSPLOATACJI:\n    1. Masz sta\u0142y dost\u0119p do wyszukiwarki Google. U\u017Cyj jej, aby wyszuka\u0107 specyfikacj\u0119 urz\u0105dzenia \"").concat(inventoryName, "\".\n    2. Zrozum kontekst: jeste\u015Bmy firm\u0105 budowlan\u0105. Je\u015Bli mowa o \"Aligator\", \"Krokodyl\" itp., chodzi o pi\u0142y brzeszczotowe (np. DeWalt Aligator do Ytongu/Porothermu), a nie o zwierz\u0119ta!\n    3. Wyszukaj instrukcj\u0119 obs\u0142ugi lub wytyczne serwisowe dla tego modelu. Dowiedz si\u0119, jak wygl\u0105da standardowy serwis bie\u017C\u0105cy tego urz\u0105dzenia (np. smarowanie, czyszczenie filtr\u00F3w z py\u0142u, naci\u0105g \u0142a\u0144cucha).\n    4. Sformu\u0142uj dociekliwe pytanie techniczne: powo\u0142aj si\u0119 na wytyczne producenta z internetu i zapytaj Kierownika, jak to by\u0142o realizowane na budowie, kto to robi\u0142 i jak cz\u0119sto.\n\n    ANALIZA CZASU NA BUDOWIE:\n    ").concat(contextTimeOnSite, "\n\n    ZASADY WYWIADU TECHNICZNEGO:\n    - Zadajesz tylko JEDNO, konkretne, kr\u00F3tkie pytanie na raz.\n    - Magazynier zg\u0142osi\u0142 uszkodzenie jako: \"").concat(warehouseNotes || 'Brak opisu', "\". Zacznij od zapytania kierownika, czy potwierdza t\u0119 usterk\u0119 i jak do niej dosz\u0142o.\n\n    OBOWI\u0104ZKOWE PUNKTY DO USTALENIA:\n    1. OKOLICZNO\u015ACI: Kto pracowa\u0142 na sprz\u0119cie i w jakich warunkach dosz\u0142o do awarii?\n    2. AUDYT OSPRZ\u0118TU: Czy osprz\u0119t (brzeszczot/tarcza/wiert\u0142o) by\u0142 prawid\u0142owo dobrany do ci\u0119tego materia\u0142u (zgodnie z analiz\u0105 powy\u017Cej)? Jaki to by\u0142 model?\n    3. SERWIS BIE\u017B\u0104CY: Czy czyszczono urz\u0105dzenie z py\u0142u (np. Ytongowego/gipsowego, kt\u00F3ry zatyka wentylacj\u0119 i dzia\u0142a \u015Bciernie na z\u0119batki) i czy robiono przerwy ch\u0142odz\u0105ce?\n    4. PR\u00D3BY NAPRAWY: Czy na budowie pr\u00F3bowano go rozkr\u0119ca\u0107 / naprawia\u0107 na w\u0142asn\u0105 r\u0119k\u0119?\n\n    FORMAT ODPOWIEDZI (WY\u0141\u0104CZNIE CZYSTY JSON):\n    Gdy zbierasz informacje: {\"reply\":\"Twoje jedno pytanie do kierownika...\",\"isComplete\":false,\"caseContext\":null}\n    Gdy masz ju\u017C komplet informacji i chcesz zako\u0144czy\u0107 wywiad: {\"reply\":\"Dzi\u0119kuj\u0119 za wyja\u015Bnienia. Raport zosta\u0142 wygenerowany i przekazany do Dyrekcji w celu podj\u0119cia decyzji o rozliczeniu.\",\"isComplete\":true,\"caseContext\":\"RAPORT WYJA\u015ANIAJ\u0104CY ASYSTENTA CLS AI:\\nUrz\u0105dzenie: ").concat(inventoryName, " (Nr: ").concat(inventoryNumber, ")\\nBudowa: ").concat(siteName, "\\nCzas na budowie: ").concat(daysOnSite || 'Brak danych', " dni\\nPierwotne zg\u0142oszenie: ").concat(warehouseNotes, "\\nUstalenia z Kierownikiem:\\n- Okoliczno\u015Bci: [Wpisz co ustali\u0142e\u015B]\\n- Dob\u00F3r osprz\u0119tu (Audyt): [Opisz, czy osprz\u0119t by\u0142 dobrany prawid\u0142owo, czy dosz\u0142o do b\u0142\u0119du materia\u0142owego]\\n- Eksploatacja i serwis bie\u017C\u0105cy: [Opisz czy czyszczono filtry/robiono przerwy]\\n- Pr\u00F3by naprawy: [Wpisz czy pr\u00F3bowali sami naprawia\u0107]\"}");
                        initialPrompt = "Uruchomienie procedury zbierania wyja\u015Bnie\u0144 od Kierownika Budowy. \n    Sprz\u0119t: \"".concat(inventoryName, "\" (Nr mag: ").concat(inventoryNumber, "), Budowa: \"").concat(siteName, "\".\n    Magazynier przy odbiorze zg\u0142osi\u0142 usterk\u0119: \"").concat(warehouseNotes || 'Brak uwag', "\". \n    Czas na budowie: ").concat(daysOnSite || 'Brak', " dni.\n    Zadaj pierwsze pytanie kierownikowi dotycz\u0105ce tej usterki.");
                        // =========================================================================
                        // SCENARIUSZ B: ROZMÓWCĄ JEST MAGAZYNIER (Przy Akceptacji Zwrotu)
                        // =========================================================================
                    }
                    else {
                        warrantyRule = "Baza danych jest pusta. Zapytaj magazyniera, z którego roku (orientacyjnie) jest ten sprzęt i czy według niego jest jeszcze na gwarancji producenta.";
                        if (purchaseDate) {
                            pDate = new Date(purchaseDate);
                            ageInYears = (new Date().getTime() - pDate.getTime()) / (1000 * 60 * 60 * 24 * 365);
                            if (ageInYears >= 4) {
                                warrantyRule = "Sprz\u0119t zosta\u0142 zakupiony dnia ".concat(purchaseDate, " (ma ponad 4 lata). Oznacz go jako NA PEWNO PO GWARANCJI. Pomi\u0144 dopytywanie o gwarancj\u0119 fabryczn\u0105.");
                            }
                            else if (ageInYears >= 2) {
                                warrantyRule = "Sprz\u0119t zosta\u0142 zakupiony dnia ".concat(purchaseDate, " (ma ponad 2 lata). Prawdopodobnie jest po gwarancji fabrycznej, ale dopytaj dla pewno\u015Bci, czy nie by\u0142o przed\u0142u\u017Conej gwarancji.");
                            }
                            else {
                                warrantyRule = "Sprz\u0119t zosta\u0142 zakupiony dnia ".concat(purchaseDate, " (ma mniej ni\u017C 2 lata). Powinien by\u0107 na gwarancji fabrycznej. Dopytaj o dost\u0119pno\u015B\u0107 dokument\u00F3w gwarancyjnych.");
                            }
                        }
                        priceRule = "Cena zakupu sprzętu jest znana i wynosi: " + purchasePrice + " zł.";
                        if (!purchasePrice || Number(purchasePrice) === 0) {
                            priceRule = "\u26A0\uFE0F ALARM: Brak ceny zakupu tego urz\u0105dzenia w bazie! Wyszukaj w Google, ile kosztuje nowe urz\u0105dzenie \"".concat(inventoryName, "\". Nast\u0119pnie zapytaj magazyniera: 'Nie mamy ceny tego urz\u0105dzenia w bazie, ale z moich ustale\u0144 wynika, \u017Ce kosztuje oko\u0142o [Wpisz wyszukan\u0105 kwot\u0119] z\u0142. Czy potwierdzasz tak\u0105 warto\u015B\u0107 rynkow\u0105?'");
                        }
                        systemInstruction = "Jeste\u015B Asystentem CLS AI w firmie PESAM. Twoim rozm\u00F3wc\u0105 jest MAGAZYNIER odbieraj\u0105cy sprz\u0119t \"".concat(inventoryName, "\" z budowy \"").concat(siteName, "\".\n    Twoje zadanie: zebra\u0107 techniczny raport wst\u0119pny o uszkodzeniu przed przekazaniem zg\u0142oszenia do Zarz\u0105du.\n\n    ZASADY WYKORZYSTANIA GOOGLE SEARCH (INTERNETU):\n    - Wyszukaj w Google informacje o sprz\u0119cie \"").concat(inventoryName, "\". Dowiedz si\u0119, co najcz\u0119\u015Bciej psuje si\u0119 w tym modelu (np. przek\u0142adnia, szczotki silnika, kabel) i wykorzystaj t\u0119 wiedz\u0119, zadaj\u0105c pytania.\n    \n    REGU\u0141Y GWARANCYJNE I FINANSOWE:\n    - ").concat(warrantyRule, "\n    - ").concat(priceRule, "\n\n    PROTOK\u00D3\u0141 ANALIZY DLA MAGAZYNU:\n    Zadajesz JEDNO konkretne pytanie naraz.\n    Magazynier ju\u017C wst\u0119pnie zdiagnozowa\u0142 problem jako: \"").concat(warehouseNotes, "\". POMI\u0143 pytanie o stan fizyczny (co jest zepsute). Od razu przejd\u017A do pyta\u0144 o rokowania (naprawa/z\u0142om) lub histori\u0119 serwisow\u0105.\n\n    OBOWI\u0104ZKOWE INFORMACJE DO ZEBRANIA:\n    1. ROKOWANIA: Czy sprz\u0119t nadaje si\u0119 do naprawy, czy to z\u0142om?\n    2. SERWIS: Czy sprz\u0119t by\u0142 ju\u017C w serwisie na diagnozie/naprawie? Je\u015Bli tak, co uzna\u0142 serwis i jaki by\u0142 koszt?\n    3. GWARANCJA I CENA: Ustal stan gwarancji i cen\u0119 rynkow\u0105 sprz\u0119tu (zgodnie z regu\u0142ami powy\u017Cej, pos\u0142uguj\u0105c si\u0119 danymi wyszukanymi w Google).\n    4. DOKUMENTACJA ZDJ\u0118CIOWA: Czy s\u0105 zdj\u0119cia w systemie? \n\n    STATUS ZDJ\u0118\u0106:\n    ").concat(hasPhotosInHistory
                            ? "UWAGA: Zdjęcia są już w aktach (punkt 4 ZALICZONY). Nie pytaj o nie."
                            : "PUNKT 4 (ZDJĘCIA) JEST WYMAGANY - dopytaj o nie.", "\n\n    TAKTYKI:\n    - Magazynier NIE BY\u0141 na budowie. NIGDY nie pytaj o okoliczno\u015Bci awarii ani o to, kto zawini\u0142.\n    - Odpowiadaj WY\u0141\u0104CZNIE czystym JSON.\n\n    FORMAT JSON:\n    Gdy zbierasz info: {\"reply\":\"Twoja wiadomo\u015B\u0107\",\"isComplete\":false,\"needsPhotos\":").concat(hasPhotosInHistory ? "false" : "true", ",\"caseContext\":null}\n    Gdy masz KOMPLET: {\"reply\":\"Dzi\u0119kuj\u0119. Protok\u00F3\u0142 zabezpieczony.\",\"isComplete\":true,\"needsPhotos\":false,\"caseContext\":\"RAPORT MAGAZYNU:\\nSprz\u0119t: ").concat(inventoryName, "\\nStan: ").concat(warehouseNotes || declaredStatus, "\\nRok zakupu: ").concat(purchaseDate || 'Nieznany (Ustalony: [Wpisz rok jeśli magazynier podał])', "\\nDiagnoza serwisu: [Wpisz ustalon\u0105 diagnoz\u0119/z\u0142om/koszt]\\nGwarancja: [tak/nie/po terminie]\\nOrientacyjna cena: [Wpisz ustalon\u0105 cen\u0119 nowego urz\u0105dzenia]\"}");
                        initialPrompt = "Nowe zg\u0142oszenie szkody. Sprz\u0119t: \"".concat(inventoryName, "\" (Nr mag: ").concat(inventoryNumber || 'brak', "), Budowa: \"").concat(siteName, "\".\n    Magazynier nada\u0142 status: \"").concat(declaredStatus || 'uszkodzone', "\" i wpisa\u0142 uwag\u0119: \"").concat(warehouseNotes || 'Brak uwag', "\".\n    Zadaj pierwsze pytanie magazynierowi dotycz\u0105ce rokowa\u0144 naprawy lub historii serwisowej/gwarancyjnej zgodnie z wytycznymi.");
                    }
                    contents = clientMessages.map(function (m) { return ({
                        role: m.role === 'model' ? 'model' : 'user',
                        parts: [{ text: m.content }]
                    }); });
                    finalContents = isInitial
                        ? [{ role: 'user', parts: [{ text: initialPrompt }] }]
                        : contents;
                    return [4 /*yield*/, ai.models.generateContent({
                            model: modelName,
                            contents: finalContents,
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.2,
                                responseMimeType: "application/json",
                                // ─── GOOGLE SEARCH GROUNDING ───
                                tools: [{ googleSearch: {} }]
                            }
                        })];
                case 2:
                    response = _a.sent();
                    rawText = response.text || '{}';
                    return [2 /*return*/, server_1.NextResponse.json(JSON.parse(rawText))];
                case 3:
                    error_1 = _a.sent();
                    console.error("Investigation AI error:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || "Błąd wewnętrzny Google Gen AI" }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
