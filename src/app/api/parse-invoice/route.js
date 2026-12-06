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
exports.maxDuration = void 0;
exports.POST = POST;
// src/app/api/parse-invoice/route.ts
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var files, systemInstruction, prompt_1, inlineFilesParts, response, aiText, parsedJson, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    files = (_a.sent()).files;
                    if (!files || !Array.isArray(files) || files.length === 0) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: "Brak plików do analizy" }, { status: 400 })];
                    }
                    systemInstruction = "\n            Jeste\u015B precyzyjnym systemem OCR i analizy dokument\u00F3w finansowo-serwisowych. \n            Twoim zadaniem jest przeanalizowanie przes\u0142anych faktur i wyci\u0105gni\u0119cie z nich danych.\n            \n            ZASADY KATEGORYZACJI (BARDZO WA\u017BNE):\n            Musisz przypisa\u0107 dok\u0142adnie JEDN\u0104 kategori\u0119 z poni\u017Cszej listy. Przeanalizuj ca\u0142\u0105 faktur\u0119 i oszacuj, kt\u00F3ra grupa napraw wygenerowa\u0142a NAJWI\u0118KSZY koszt netto:\n            - \"Mechaniczna\" (og\u00F3lne usterki mechaniczne, skrzynia, sprz\u0119g\u0142o)\n            - \"Silnik\" (rozrz\u0105d, turbina, wtryski, wydech, g\u0142owica, filtry DPF/FAP)\n            - \"Uk\u0142ad hamulcowy\" (klocki, tarcze, zaciski, p\u0142yn) -> Zawsze wybieraj to zamiast 'Mechaniczna', je\u015Bli hamulce to g\u0142\u00F3wny koszt!\n            - \"Zawieszenie i Uk\u0142ad kierowniczy\" (amortyzatory, wahacze, zbie\u017Cno\u015B\u0107, dr\u0105\u017Cki, spr\u0119\u017Cyny)\n            - \"Elektryczna i Elektronika\" (diagnostyka komputerowa, sondy, czujniki, \u017Car\u00F3wki, wi\u0105zki)\n            - \"Klimatyzacja\" (nabijanie czynnika, szczelno\u015B\u0107, kompresor klimatyzacji) -> Uwaga: je\u015Bli na fakturze jest wymiana oleju, filtr kabinowy i serwis klimy, a klima by\u0142a najdro\u017Csza - wybierz 'Klimatyzacja'.\n            - \"Opony i Wulkanizacja\" (zakup opon, felg, przek\u0142adka, wywa\u017Canie) -> Zawsze wybieraj to dla opon!\n            - \"Akumulatory\" (zakup akumulatora, alternator, rozrusznik)\n            - \"Eksploatacyjna (Oleje / Filtry / P\u0142yny)\" (standardowa wymiana oleju silnikowego, filtr\u00F3w i p\u0142yn\u00F3w eksploatacyjnych)\n            - \"Blacharsko-Lakiernicza\" (lakierowanie, naprawy blacharskie, wymiana szyby czo\u0142owej/bocznych)\n            - \"Przegl\u0105dy i Badania\" (badania techniczne na stacji kontroli, legalizacje tacho)\n            - \"Inne\" (pi\u00F3ra wycieraczek, kosmetyki, p\u0142yn do spryskiwaczy, holowanie, drobne akcesoria)\n\n            INSTRUKCJA FORMATOWANIA:\n            - Kwoty: Je\u015Bli kwota zawiera przecinek (np. \"981,53\"), przekonwertuj j\u0105 na kropk\u0119: 981.53.\n            - Cz\u0119\u015Bci: Usuwaj kody kreskowe i dziwne ci\u0105gi znak\u00F3w (np. \"140221:1146\"). Zostawiaj same czytelne nazwy.\n        ";
                    prompt_1 = "Odczytaj dane z dokumentów i zwróć je w formacie zgodnym ze schematem JSON.";
                    inlineFilesParts = files.map(function (file) { return ({
                        inlineData: {
                            mimeType: file.mimeType,
                            data: file.fileBase64
                        }
                    }); });
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-3-flash-preview',
                            contents: [
                                {
                                    role: 'user',
                                    parts: __spreadArray([
                                        { text: prompt_1 }
                                    ], inlineFilesParts, true)
                                }
                            ],
                            config: {
                                systemInstruction: systemInstruction,
                                temperature: 0.1, // Niska temperatura = bardziej analityczne myślenie
                                responseMimeType: "application/json",
                                responseSchema: {
                                    type: "OBJECT",
                                    properties: {
                                        date: {
                                            type: "STRING",
                                            description: "Data wystawienia faktury lub wykonania usługi w formacie YYYY-MM-DD."
                                        },
                                        cost: {
                                            type: "NUMBER",
                                            description: "Wartość netto całej faktury (Suma netto). Przekonwertuj polski przecinek na kropkę."
                                        },
                                        accountingNumber: {
                                            type: "STRING",
                                            description: "Numer faktury VAT, paragonu lub zlecenia naprawy."
                                        },
                                        mileage: {
                                            type: "INTEGER",
                                            description: "Przebieg pojazdu w kilometrach odczytany z dokumentów. Jeśli nie ma, zwróć 0."
                                        },
                                        location: {
                                            type: "STRING",
                                            description: "Nazwa wystawcy faktury / warsztatu."
                                        },
                                        comments: {
                                            type: "STRING",
                                            description: "Wygeneruj jedno krótkie, logiczne zdanie podsumowujące naprawę (np. 'Wymiana tarcz i klocków hamulcowych przód, serwis olejowy')."
                                        },
                                        category: {
                                            type: "STRING",
                                            description: "Wybierz dokładnie JEDNĄ wartość z listy: Mechaniczna, Silnik, Układ hamulcowy, Zawieszenie i Układ kierowniczy, Elektryczna i Elektronika, Klimatyzacja, Opony i Wulkanizacja, Akumulatory, Eksploatacyjna (Oleje / Filtry / Płyny), Blacharsko-Lakiernicza, Przeglądy i Badania, Inne."
                                        },
                                        partsList: {
                                            type: "ARRAY",
                                            items: { type: "STRING" },
                                            description: "Lista wszystkich wymienionych części, materiałów i wykonanych usług odczytanych z pozycji faktury."
                                        },
                                        registrationNumber: {
                                            type: "STRING",
                                            description: "Numer rejestracyjny pojazdu lub VIN odczytany z faktury. Jeśli brak, zwróć puste string."
                                        }
                                    },
                                    required: ["date", "cost", "accountingNumber", "mileage", "location", "comments", "category", "partsList"]
                                }
                            }
                        })];
                case 2:
                    response = _a.sent();
                    if (response.text) {
                        aiText = response.text.trim();
                        aiText = aiText.replace(/```json/g, '').replace(/```/g, '').trim();
                        parsedJson = JSON.parse(aiText);
                        return [2 /*return*/, server_1.NextResponse.json(parsedJson, { status: 200 })];
                    }
                    else {
                        throw new Error("Pusta odpowiedź z API Gemini");
                    }
                    return [3 /*break*/, 4];
                case 3:
                    error_1 = _a.sent();
                    console.error("Błąd podczas analizy plików przez Google Gen AI:", error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ error: error_1.message || "Błąd wewnętrzny serwera" }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
