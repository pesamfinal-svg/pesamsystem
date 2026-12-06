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
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
// Baza orientacyjnych cen rynkowych (PLN) – WYŁĄCZNIE jako fallback
// dla pozycji, które nie mają ceny zakupu w bazie PESAM!
var FALLBACK_PRICES = {
    "ogrodzenie": 120,
    "ogrodzenie mobilne": 125,
    "ramka": 110,
    "podstawa": 45,
    "podstawa betonowa": 45,
    "podpora": 55,
    "obejma": 8,
    "zawias": 25,
    "zamek": 35,
    "koło": 40,
    "łata": 160,
    "łata do niwelatora": 180,
    "kęgi": 75,
    "cęgi": 75,
    "cęgi zbrojarskie": 85,
    "młotek": 45,
    "młotek ciesielski": 60,
    "taczka": 190,
    "taczki": 190,
    "kilof": 70,
    "ochronniki": 40,
    "ochronniki akustyczne": 50,
    "przewód": 350,
    "kabel": 250,
    "cyrkularka": 2200,
    "piła stołowa": 2400,
    "osuszacz": 3200,
    "osuszacz powietrza": 3500,
    "rusztowanie": 250,
    "szalunek": 300,
    "dźwigar": 85,
    "stempel": 75,
    "wkrętarka": 650,
    "wiertarka": 550,
    "młot udarowy": 1800,
    "szlifierka": 450,
    "poziomica": 110,
    "laser": 1200,
    "niwelator": 1600
};
function getFallbackEstimate(name) {
    var lower = name.toLowerCase().trim();
    for (var _i = 0, _a = Object.entries(FALLBACK_PRICES); _i < _a.length; _i++) {
        var _b = _a[_i], key = _b[0], val = _b[1];
        if (lower.includes(key)) {
            return { price: val, source: "Katalog cen rynkowych PESAM (brak ceny zakupu w bazie)" };
        }
    }
    return { price: 100, source: "Szacunek domyślny (brak ceny zakupu w bazie)" };
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, items, estimates, itemsNeedingAI, _i, items_1, item, ai, itemLines, prompt_1, response, text, cleanJson, parsed, _a, _b, est, aiErr_1, _c, items_2, item, fb, error_1;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 6, , 7]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _d.sent();
                    items = body.items || [];
                    if (!items || items.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: true, estimates: {} })];
                    }
                    estimates = {};
                    itemsNeedingAI = [];
                    for (_i = 0, items_1 = items; _i < items_1.length; _i++) {
                        item = items_1[_i];
                        if (item.purchasePrice && item.purchasePrice > 0) {
                            // Mamy realną cenę z bazy – użyj jej; AI nie jest potrzebne
                            estimates[item.id] = {
                                estimatedUnitCost: Math.round(item.purchasePrice),
                                reasoning: "Cena zakupu z bazy inwentaryzacyjnej PESAM: ".concat(item.purchasePrice, " z\u0142 / szt.")
                            };
                        }
                        else if (item.userPriceHint && item.userPriceHint > 0) {
                            // Użytkownik podał zapamiętaną cenę – traktuj jako pewną
                            estimates[item.id] = {
                                estimatedUnitCost: Math.round(item.userPriceHint),
                                reasoning: "Cena podana przez u\u017Cytkownika: ".concat(item.userPriceHint, " z\u0142 / szt.")
                            };
                        }
                        else {
                            // Brak ceny zakupu → wyślij do AI po oszacowanie
                            itemsNeedingAI.push(item);
                        }
                    }
                    if (!(itemsNeedingAI.length > 0)) return [3 /*break*/, 5];
                    _d.label = 2;
                case 2:
                    _d.trys.push([2, 4, , 5]);
                    ai = new genai_1.GoogleGenAI({
                        vertexai: true,
                        project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
                        location: 'global'
                    });
                    itemLines = itemsNeedingAI.map(function (i) {
                        var line = "- ID: \"".concat(i.id, "\" | Nazwa: \"").concat(i.name, "\" | Ilo\u015B\u0107: ").concat(i.quantity, " ").concat(i.unit || "szt.");
                        if (i.brandHint)
                            line += " | Marka/Model: ".concat(i.brandHint);
                        if (i.userPriceHint && i.userPriceHint > 0)
                            line += " | Podana przez u\u017Cytkownika cena: ".concat(i.userPriceHint, " z\u0142 (zweryfikuj czy realna)");
                        return line;
                    }).join('\n');
                    prompt_1 = "Jeste\u015B ekspertem ds. kosztorysowania dla polskiej firmy budowlanej PESAM.\nPoni\u017Csze pozycje NIE maj\u0105 ceny zakupu w naszej bazie \u2013 wyszukaj i podaj aktualn\u0105 orientacyjn\u0105 warto\u015B\u0107.\nSkorzystaj z internetu, aby sprawdzi\u0107 aktualne ceny rynkowe w Polsce (sklepy budowlane, hurtownie).\n\nZasady wyceny:\n- Dla utraconego sprz\u0119tu/narz\u0119dzi: podaj cen\u0119 zakupu nowego zamiennika na polskim rynku (cena hurtowa netto PLN)\n- Dla us\u0142ug naprawy: podaj szacunkowy koszt naprawy (robocizna serwisowa + cz\u0119\u015Bci zamienne) w PLN netto\n- Dla materia\u0142\u00F3w jednorazowych: cen\u0119 rynkow\u0105 za jednostk\u0119 w Polsce\n- JE\u015ALI u\u017Cytkownik poda\u0142 mark\u0119/model lub cen\u0119 \u2013 uwzgl\u0119dnij to jako wskaz\u00F3wk\u0119 i zweryfikuj\n\nPozycje do oszacowania:\n".concat(itemLines, "\n\nWA\u017BNE: Odpowiedz WY\u0141\u0104CZNIE poprawnym formatem JSON bez \u017Cadnych ozdobnik\u00F3w markdown.\nFormat: { \"estimates\": [ { \"id\": \"...\", \"price\": 123, \"reasoning\": \"Sk\u0105d cena (sklep/hurtownia)\" } ] }");
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: prompt_1,
                            config: {
                                tools: [{ googleSearch: {} }],
                            }
                        })];
                case 3:
                    response = _d.sent();
                    text = response.text || "";
                    cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
                    parsed = JSON.parse(cleanJson);
                    if (parsed && Array.isArray(parsed.estimates)) {
                        for (_a = 0, _b = parsed.estimates; _a < _b.length; _a++) {
                            est = _b[_a];
                            estimates[est.id] = {
                                estimatedUnitCost: Math.round(Number(est.price) || 0),
                                reasoning: "\u26A0\uFE0F Szacunek AI (brak ceny w bazie): ".concat(est.reasoning || "Wycena orientacyjna")
                            };
                        }
                    }
                    return [3 /*break*/, 5];
                case 4:
                    aiErr_1 = _d.sent();
                    console.warn("Brak odpowiedzi z modelu Gemini dla wyceny, użyto katalogu cen PESAM:", aiErr_1);
                    return [3 /*break*/, 5];
                case 5:
                    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    // ETAP 3: Ostateczny fallback dla pozycji, których AI też nie wyceniło
                    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                    for (_c = 0, items_2 = items; _c < items_2.length; _c++) {
                        item = items_2[_c];
                        if (!estimates[item.id] || estimates[item.id].estimatedUnitCost <= 0) {
                            fb = getFallbackEstimate(item.name);
                            estimates[item.id] = {
                                estimatedUnitCost: fb.price,
                                reasoning: "\u26A0\uFE0F ".concat(fb.source, " \u2013 sprawd\u017A r\u0119cznie!")
                            };
                        }
                    }
                    return [2 /*return*/, server_1.NextResponse.json({ success: true, estimates: estimates })];
                case 6:
                    error_1 = _d.sent();
                    console.error("Błąd endpointu wyceny:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: error_1.message }, { status: 500 })];
                case 7: return [2 /*return*/];
            }
        });
    });
}
