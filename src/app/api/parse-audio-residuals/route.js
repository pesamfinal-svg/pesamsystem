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
exports.maxDuration = void 0;
exports.POST = POST;
// src/app/api/parse-audio-residuals/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var residualCategories_1 = require("@/lib/constants/residualCategories");
var admin_1 = require("@/lib/firebase/admin");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var _a, audioUrl, _b, mimeType, bossRules, warehouseRules, _c, bossCategoryRules_1, _d, warehouseCategoryRules_1, audioResponse, arrayBuffer, base64Audio, activeCategories_1, catDoc, e_1, storageLocations, capDoc, e_2, categoryRulesFormatted, storageLocationsFormatted, categoriesList, systemInstruction, cleanMime, response, aiText, parsedJson, err_1;
        var _e, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 13, , 14]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    _a = _g.sent(), audioUrl = _a.audioUrl, _b = _a.mimeType, mimeType = _b === void 0 ? 'audio/webm' : _b, bossRules = _a.bossRules, warehouseRules = _a.warehouseRules, _c = _a.bossCategoryRules, bossCategoryRules_1 = _c === void 0 ? {} : _c, _d = _a.warehouseCategoryRules, warehouseCategoryRules_1 = _d === void 0 ? {} : _d;
                    if (!audioUrl) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak linku do pliku audio" }, { status: 400 })];
                    }
                    return [4 /*yield*/, fetch(audioUrl)];
                case 2:
                    audioResponse = _g.sent();
                    if (!audioResponse.ok) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Nie udało się pobrać pliku audio" }, { status: 400 })];
                    }
                    return [4 /*yield*/, audioResponse.arrayBuffer()];
                case 3:
                    arrayBuffer = _g.sent();
                    base64Audio = Buffer.from(arrayBuffer).toString('base64');
                    activeCategories_1 = residualCategories_1.RESIDUAL_MAIN_CATEGORIES;
                    _g.label = 4;
                case 4:
                    _g.trys.push([4, 6, , 7]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/residual_categories").get()];
                case 5:
                    catDoc = _g.sent();
                    if (catDoc.exists && Array.isArray((_e = catDoc.data()) === null || _e === void 0 ? void 0 : _e.categories) && catDoc.data().categories.length > 0) {
                        activeCategories_1 = catDoc.data().categories;
                    }
                    return [3 /*break*/, 7];
                case 6:
                    e_1 = _g.sent();
                    console.warn("Błąd pobierania residual_categories w API, używam domyślnych:", e_1);
                    return [3 /*break*/, 7];
                case 7:
                    storageLocations = [];
                    _g.label = 8;
                case 8:
                    _g.trys.push([8, 10, , 11]);
                    return [4 /*yield*/, admin_1.adminDb.doc("settings/warehouse_capacity").get()];
                case 9:
                    capDoc = _g.sent();
                    if (capDoc.exists && Array.isArray((_f = capDoc.data()) === null || _f === void 0 ? void 0 : _f.locations) && capDoc.data().locations.length > 0) {
                        storageLocations = capDoc.data().locations;
                    }
                    return [3 /*break*/, 11];
                case 10:
                    e_2 = _g.sent();
                    console.warn("Błąd pobierania warehouse_capacity w API:", e_2);
                    return [3 /*break*/, 11];
                case 11:
                    categoryRulesFormatted = activeCategories_1.map(function (cat) {
                        var _a, _b;
                        var bRule = (_a = bossCategoryRules_1[cat.id]) === null || _a === void 0 ? void 0 : _a.trim();
                        var wRule = (_b = warehouseCategoryRules_1[cat.id]) === null || _b === void 0 ? void 0 : _b.trim();
                        if (!bRule && !wRule)
                            return null;
                        return "--- Kategoria: ".concat(cat.name, " (").concat(cat.id, ") ---\n").concat(bRule ? "Wytyczne Szefa: ".concat(bRule) : '', "\n").concat(wRule ? "Wytyczne Magazynu: ".concat(wRule) : '');
                    }).filter(Boolean).join('\n\n');
                    storageLocationsFormatted = storageLocations.length > 0
                        ? storageLocations.map(function (loc) {
                            var fillPct = loc.totalCapacity > 0 ? Math.round(((loc.currentOccupied || 0) / loc.totalCapacity) * 100) : 0;
                            var catNames = (loc.categories || []).map(function (catId) {
                                var match = activeCategories_1.find(function (c) { return c.id === catId; });
                                return match ? match.name : catId;
                            }).join(', ');
                            var status = fillPct >= (loc.criticalThreshold || 85)
                                ? '🚨 PRZEPEŁNIENIE KRYTYCZNE'
                                : fillPct >= (loc.alertThreshold || 70)
                                    ? '⚠️ WYSOKIE ZAPEŁNIENIE (OSTRZEŻENIE)'
                                    : '🟢 MIEJSCE DOSTĘPNE';
                            return "- Miejsce: \"".concat(loc.name, "\" (Pojemno\u015B\u0107: ").concat(loc.totalCapacity, " JPP, Zaj\u0119te: ").concat(loc.currentOccupied || 0, " JPP, Zape\u0142nienie: ").concat(fillPct, "% [").concat(status, "]) -> Sk\u0142adowane kategorie: [").concat(catNames || 'brak', "]");
                        }).join('\n')
                        : '';
                    categoriesList = activeCategories_1.map(function (c) {
                        return "- \"".concat(c.name, "\" (przyk\u0142ady podkategorii: ").concat(c.subcategories.slice(0, 5).join(', '), ")");
                    }).join('\n');
                    systemInstruction = "\n            Jeste\u015B in\u017Cynierem budowlanym i pracownikiem magazynu firmy PESAM.\n            Twoim zadaniem jest ods\u0142uchanie notatki g\u0142osowej nagranej przez kierowc\u0119 na budowie.\n            Kierowca wymienia resztki budowlane, pozosta\u0142o\u015Bci materia\u0142\u00F3w, chemi\u0119 budowlan\u0105, profile, worki z klejem/gipsem, ko\u0144c\u00F3wki kabli itp., kt\u00F3re zabiera z budowy do magazynu lub do utylizacji.\n\n            OFICJALNYCH 12 G\u0141\u00D3WNYCH KATEGORII W SYSTEMIE PESAM (MUSISZ DOK\u0141ADNIE DOPASOWA\u0106 DO JEDNEJ Z NICH):\n            ".concat(categoriesList, "\n\n            ").concat(bossRules ? "OG\u00D3LNE REGU\u0141Y I WYTYCZNE SZEFA / DYREKCJI FIRMY PESAM:\n\"\"\"".concat(bossRules, "\"\"\"\n") : '', "\n            ").concat(warehouseRules ? "OG\u00D3LNE REGU\u0141Y I WYTYCZNE MAGAZYNU G\u0141\u00D3WNEGO PESAM:\n\"\"\"".concat(warehouseRules, "\"\"\"\n") : '', "\n\n            ").concat(categoryRulesFormatted ? "SZCZEG\u00D3\u0141OWE REGU\u0141Y DLA POSZCZEG\u00D3LNYCH KATEGORII:\n".concat(categoryRulesFormatted, "\n") : '', "\n\n            ").concat(storageLocationsFormatted ? "STAN I MIEJSCA SK\u0141ADOWANIA W MAGAZYNIE:\n".concat(storageLocationsFormatted, "\n\nZASADA MIEJSC SK\u0141ADOWANIA:\nDla ka\u017Cdego materia\u0142u sprawd\u017A, do kt\u00F3rego miejsca sk\u0142adowania nale\u017Cy jego kategoria.\nUstal 'storageLocation' jako nazw\u0119 tego miejsca (lub puste je\u015Bli brak).\nJe\u015Bli to miejsce sk\u0142adowania ma wysokie zape\u0142nienie (>= 70% lub krytyczne >= 85%), KONIECZNIE dopisz to w 'ruleNotes' (np. \"Uwaga: Trafia na Plac Zewn\u0119trzny, kt\u00F3ry jest zaj\u0119ty w 70%!\").\n") : '', "\n\n            Zadanie:\n            1. Zapisz dok\u0142adn\u0105, pe\u0142n\u0105 transkrypcj\u0119 mowy na tekst ('transcription') - dok\u0142adnie to, co kierowca powiedzia\u0142 w notatce.\n            2. Wyodr\u0119bnij z nagrania wszystkie wymienione pozycje materia\u0142owe ('residuals').\n            Dla ka\u017Cdej pozycji ustal:\n            1. 'name' - czytelna, standardowa polska nazwa materia\u0142u (np. 'Worek kleju do siatki', 'Profile sufitowe CD60 3m', 'Resztka farby bia\u0142ej gruntuj\u0105cej')\n            2. 'category' - nazwa dok\u0142adnie jednej z 12 powy\u017Cszych g\u0142\u00F3wnych kategorii (np. 'Kleje i Zaprawy', 'Pustaki, Bloczki i Ceg\u0142y', 'P\u0142yty GK i Profile' itd.)\n            3. 'subcategory' - najbardziej pasuj\u0105ca podkategoria (np. 'Klej do siatki i styropianu', 'Bloczek gazobeton / termobet', 'Profile sufitowe CD60')\n            4. 'quantity' - liczba sztuk, opakowa\u0144, work\u00F3w, metr\u00F3w (je\u015Bli nie podano precyzyjnie liczby, przyjmij 1)\n            5. 'unit' - jednostka miary: 'szt.', 'worek', 'opak.', 'mb', 'kg', 'm\u00B2', 'litr', 'wiaderko', 'paleta', 'kr\u0105g'\n            6. 'isWaste' - warto\u015B\u0107 boolean: true je\u015Bli kierowca m\u00F3wi o \u015Bmieciach, zniszczonych odpadach, resztkach nienadaj\u0105cych si\u0119 do u\u017Cycia; false je\u015Bli materia\u0142 jest pe\u0142nowarto\u015Bciowy / u\u017Cyteczny do ponownego wykorzystania.\n            7. 'rulesCompliant' - warto\u015B\u0107 boolean: true je\u015Bli materia\u0142 spe\u0142nia regu\u0142y og\u00F3lne oraz regu\u0142y swojej kategorii; false je\u015Bli narusza jak\u0105kolwiek regu\u0142\u0119 Szefa lub Magazynu.\n            8. 'ruleNotes' - zwi\u0119z\u0142y komentarz oceny regu\u0142 oraz ew. ostrze\u017Cenie o zape\u0142nieniu miejsca sk\u0142adowania.\n            9. 'storageLocation' - nazwa miejsca sk\u0142adowania (np. 'Plac Zewn\u0119trzny', 'Magazyn Farb i Chemii') lub null je\u015Bli nieprzypisane.\n            10. 'storageFillPercentage' - aktualny procent zape\u0142nienia tego miejsca sk\u0142adowania w magazynie (liczba np. 70) lub null.\n            11. 'estimatedJpp' - szacowana zaj\u0119to\u015B\u0107 w jednostkach powierzchni paletowej JPP (liczba z dok\u0142adno\u015Bci\u0105 do 2 miejsc po przecinku, np. 1.0 dla pe\u0142nej palety, 2.0 dla 2 palet, 0.2 dla ok. 10 work\u00F3w, 0.05 dla pojedynczych wiader/work\u00F3w). Je\u015Bli odpad do utylizacji lub zerowy gabaryt, podaj 0.\n        ");
                    cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [
                                        { text: "Przeanalizuj nagranie audio kierowcy z budowy, sporządź pełną transkrypcję, przypisz każdą pozycję do jednej z 12 głównych kategorii PESAM i zweryfikuj zgodność z regułami Szefa oraz Magazynu." },
                                        {
                                            inlineData: {
                                                mimeType: cleanMime,
                                                data: base64Audio
                                            }
                                        }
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
                                        transcription: {
                                            type: genai_1.Type.STRING,
                                            description: "Dokładny, pełny zapis słowo w słowo całej wypowiedzi kierowcy z nagrania."
                                        },
                                        residuals: {
                                            type: genai_1.Type.ARRAY,
                                            description: "Lista rozpoznanych resztek budowlanych z nagrania skategoryzowana do 12 głównych grup wraz z weryfikacją reguł.",
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Nazwa materiału lub resztki budowlanej."
                                                    },
                                                    category: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Dokładna nazwa jednej z 12 głównych kategorii PESAM."
                                                    },
                                                    subcategory: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Konkretna podkategoria materiału."
                                                    },
                                                    quantity: {
                                                        type: genai_1.Type.NUMBER,
                                                        description: "Ilość materiału."
                                                    },
                                                    unit: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Jednostka miary (np. szt., worek, opak., mb, kg, litr)."
                                                    },
                                                    isWaste: {
                                                        type: genai_1.Type.BOOLEAN,
                                                        description: "Czy jest to odpad do utylizacji."
                                                    },
                                                    rulesCompliant: {
                                                        type: genai_1.Type.BOOLEAN,
                                                        description: "Czy pozycja spełnia reguły Szefa i Magazynu."
                                                    },
                                                    ruleNotes: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Ocena lub uwagi na podstawie reguł Szefa i Magazynu."
                                                    },
                                                    storageLocation: {
                                                        type: genai_1.Type.STRING,
                                                        description: "Nazwa sugerowanego miejsca składowania (np. Plac Zewnętrzny, Magazyn Farb i Chemii) lub null."
                                                    },
                                                    storageFillPercentage: {
                                                        type: genai_1.Type.NUMBER,
                                                        description: "Aktualny procent zapełnienia tego miejsca składowania (liczba od 0 do 100) lub null."
                                                    },
                                                    estimatedJpp: {
                                                        type: genai_1.Type.NUMBER,
                                                        description: "Szacowany wpływ na zajętość strefy w JPP (np. 1.0 dla palety, 0.2 dla kilku worków, 0.05 dla drobnicy)."
                                                    }
                                                },
                                                required: ["name", "category", "subcategory", "quantity", "unit", "isWaste", "rulesCompliant", "ruleNotes"]
                                            }
                                        }
                                    },
                                    required: ["transcription", "residuals"]
                                }
                            }
                        })];
                case 12:
                    response = _g.sent();
                    if (response.text) {
                        aiText = response.text.trim();
                        aiText = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
                        parsedJson = JSON.parse(aiText);
                        return [2 /*return*/, server_1.NextResponse.json(parsedJson, { status: 200 })];
                    }
                    else {
                        return [2 /*return*/, server_1.NextResponse.json({ transcription: "", residuals: [] }, { status: 200 })];
                    }
                    return [3 /*break*/, 14];
                case 13:
                    err_1 = _g.sent();
                    console.error("Błąd transkrypcji audio pozostałości:", err_1);
                    return [2 /*return*/, server_1.NextResponse.json({
                            residuals: [],
                            warning: "Błąd transkrypcji AI: " + (err_1.message || "Błąd wewnętrzny")
                        }, { status: 200 })]; // Zwracamy status 200 z pustą listą, aby nie blokować kierowcy
                case 14: return [2 /*return*/];
            }
        });
    });
}
