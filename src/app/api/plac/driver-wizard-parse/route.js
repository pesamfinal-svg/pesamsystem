"use strict";
// src/app/api/plac/driver-wizard-parse/route.ts
//
// Lekki endpoint pomocniczy dla Kreatora Kierowcy („Najpierw Mów -> AI Wskazuje Braki”) w /plac/meldunek.
// Parsuje nagranie audio lub tekst w locie (bez zapisu do Firestore) z użyciem gemini-2.5-flash.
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
exports.runtime = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var gemini_retry_1 = require("@/lib/ai/gemini-retry");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global',
});
exports.runtime = 'nodejs';
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var contentType, text, step, activeSites_1, knownVendors, currentDraft_1, audioBuffer, audioMime, formData, rawStep, sitesRaw, parsed_1, vendorsRaw, parsed_2, draftRaw, parsed_3, audioFile, _a, _b, body, rawStep, sitesContext, vendorsContext, draftContext, parts, response, parsed, resolvedSiteId_1, resolvedSiteHint, siteCandidates, foundSite, deterministic, mode, vendorHint, wzRef, declaredLineCount, rawItems, prevSite, finalItems, transcript, missingFields, isRepairExpense, purposeNote, error_1;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    _c.trys.push([0, 8, , 9]);
                    contentType = req.headers.get('content-type') || '';
                    text = '';
                    step = 'FULL';
                    activeSites_1 = [];
                    knownVendors = [];
                    currentDraft_1 = null;
                    audioBuffer = null;
                    audioMime = 'audio/webm';
                    if (!contentType.includes('multipart/form-data')) return [3 /*break*/, 4];
                    return [4 /*yield*/, req.formData()];
                case 1:
                    formData = _c.sent();
                    text = String(formData.get('text') || '').trim();
                    rawStep = String(formData.get('step') || 'FULL').toUpperCase();
                    if (rawStep === 'FULL' ||
                        rawStep === 'FOLLOWUP' ||
                        rawStep === 'SITE' ||
                        rawStep === 'VENDOR' ||
                        rawStep === 'ITEMS') {
                        step = rawStep;
                    }
                    sitesRaw = formData.get('activeSites');
                    if (sitesRaw) {
                        try {
                            parsed_1 = JSON.parse(sitesRaw);
                            if (Array.isArray(parsed_1))
                                activeSites_1 = parsed_1;
                        }
                        catch (_d) {
                            activeSites_1 = [];
                        }
                    }
                    vendorsRaw = formData.get('knownVendors');
                    if (vendorsRaw) {
                        try {
                            parsed_2 = JSON.parse(vendorsRaw);
                            if (Array.isArray(parsed_2))
                                knownVendors = parsed_2.map(String);
                        }
                        catch (_e) {
                            knownVendors = [];
                        }
                    }
                    draftRaw = formData.get('currentDraft');
                    if (draftRaw) {
                        try {
                            parsed_3 = JSON.parse(draftRaw);
                            if (parsed_3 && typeof parsed_3 === 'object')
                                currentDraft_1 = parsed_3;
                        }
                        catch (_f) {
                            currentDraft_1 = null;
                        }
                    }
                    audioFile = formData.get('audio');
                    if (!(audioFile && audioFile.size > 0)) return [3 /*break*/, 3];
                    audioMime = audioFile.type || 'audio/webm';
                    _b = (_a = Buffer).from;
                    return [4 /*yield*/, audioFile.arrayBuffer()];
                case 2:
                    audioBuffer = _b.apply(_a, [_c.sent()]);
                    _c.label = 3;
                case 3: return [3 /*break*/, 6];
                case 4: return [4 /*yield*/, req.json()];
                case 5:
                    body = _c.sent();
                    text = String(body.text || '').trim();
                    rawStep = String(body.step || 'FULL').toUpperCase();
                    if (rawStep === 'FULL' ||
                        rawStep === 'FOLLOWUP' ||
                        rawStep === 'SITE' ||
                        rawStep === 'VENDOR' ||
                        rawStep === 'ITEMS') {
                        step = rawStep;
                    }
                    if (Array.isArray(body.activeSites))
                        activeSites_1 = body.activeSites;
                    if (Array.isArray(body.knownVendors))
                        knownVendors = body.knownVendors.map(String);
                    if (body.currentDraft && typeof body.currentDraft === 'object') {
                        currentDraft_1 = body.currentDraft;
                    }
                    _c.label = 6;
                case 6:
                    if (!text && !audioBuffer) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: false, error: 'Wymagane jest nagranie audio lub tekst do analizy.' }, { status: 400 })];
                    }
                    sitesContext = activeSites_1.length > 0
                        ? activeSites_1.map(function (s) { return "- id=\"".concat(s.id, "\" | nazwa=\"").concat(s.name, "\"").concat(s.location ? " (".concat(s.location, ")") : ''); }).join('\n')
                        : '(brak listy budów)';
                    vendorsContext = knownVendors.length > 0 ? knownVendors.join(', ') : 'Ogrodnik Ruciak, CMB Dębica, Bricoman / Brico, SIG, Castorama';
                    draftContext = currentDraft_1
                        ? "\nObecny stan formularza kierowcy (TRYB ".concat(step, " \u2014 ZACHOWAJ i SCAL pola, kt\u00F3re kierowca ju\u017C poda\u0142, a zmie\u0144 lub uzupe\u0142nij TYLKO te, kt\u00F3rych dotyczy nowa wypowied\u017A):\n").concat(JSON.stringify(currentDraft_1, null, 2), "\n")
                        : '';
                    parts = [];
                    if (audioBuffer) {
                        parts.push({
                            inlineData: {
                                mimeType: audioMime,
                                data: audioBuffer.toString('base64'),
                            },
                        });
                    }
                    parts.push({
                        text: "Jeste\u015B asystentem logistyki budowlanej PESAM. Analizujesz wypowied\u017A kierowcy w kreatorze meldunku (tryb: ".concat(step, ").\n").concat(text ? "Tekst kierowcy: \"".concat(text, "\"") : 'Przeanalizuj załączone nagranie audio kierowcy.', "\n").concat(draftContext, "\nAktywne budowy:\n").concat(sitesContext, "\n\nZnane hurtownie/sklepy:\n").concat(vendorsContext, "\n\nZasady dopasowania:\n1. Dopasuj dok\u0142adnie `site_id` je\u015Bli wypowied\u017A jednoznacznie pasuje do jednej budowy z listy (np. \"na hal\u0119 czterysta w D\u0119bicy\" -> TC D\u0118BICA H400 \u015ACIANA, \"na Tuch\u00F3w\" -> CZP TUCH\u00D3W).\n2. NIEJEDNOZNACZNA BUDOWA: Je\u015Bli wypowied\u017A pasuje do WI\u0118CEJ NI\u017B JEDNEJ budowy (np. kierowca powiedzia\u0142 \"na TC\" albo \"w D\u0119bicy\", a na li\u015Bcie s\u0105 2+ budowy z \"TC\" / \"D\u0119bica\"), ustaw `site_id: null`, wpisz w `site_hint` to co powiedzia\u0142 kierowca (np. \"TC\") i zwr\u00F3\u0107 wszystkie pasuj\u0105ce obiekty w `site_candidates` (`[{ id, name, location }]`).\n3. Je\u015Bli to tryb FOLLOWUP i w `currentDraft` by\u0142y ju\u017C wybrane/rozpoznane pola (np. `site_id`, `vendor_hint`, `purchase_mode`, `items`), NIE KASUJ ich, je\u015Bli nowa wypowied\u017A ich nie zmienia. Nowe towary dopisz do listy `items`.\n4. ZAKAZ WYMY\u015ALANIA ILO\u015ACI I LICZBY POZYCJI:\n   - Je\u015Bli kierowca nie poda\u0142 dok\u0142adnej liczby sztuk (powiedzia\u0142 np. tylko \u00ABp\u0142yty OSB\u00BB, \u00ABpianka i ko\u0142ki\u00BB, \u00ABjakie\u015B wkr\u0119ty\u00BB), ustaw `quantity: null` i `unit: null`. NIE wpisuj domy\u015Blnego `1`!\n   - `declared_line_count` ustaw WY\u0141\u0104CZNIE wtedy, gdy kierowca wyra\u017Anie powiedzia\u0142 liczb\u0119 pozycji (np. \"5 pozycji\" -> 5), w przeciwnym razie `null`.\n\nZwr\u00F3\u0107 JSON:\n- transcript: dok\u0142adna transkrypcja nowej wypowiedzi po polsku.\n- site_id: id jednoznacznie pasuj\u0105cej budowy z listy lub null.\n- site_hint: nazwa budowy (z listy lub podyktowana przez kierowc\u0119) lub null.\n- site_candidates: tablica pasuj\u0105cych bud\u00F3w [{ id, name, location }] gdy budowa jest niejednoznaczna (2+ kandydat\u00F3w), inaczej [].\n- vendor_hint: nazwa hurtowni/sklepu (dopasuj do znanej nazwy je\u015Bli pasuje, np. \"Brico\" -> \"Bricoman / Brico\") lub null.\n- purchase_mode: \"DIRECT_KSEF\" (gdy m\u00F3wi faktura, KSeF, bez WZ, od r\u0119ki) albo \"WZ_DELIVERY\" (gdy m\u00F3wi WZ, wz-ka, kwit, podaje nr WZ) albo null je\u015Bli nie okre\u015Blono.\n- wz_ref: numer WZ je\u015Bli zosta\u0142 podany (np. \"WZP/1653\"), w przeciwnym razie null.\n- declared_line_count: liczba pozycji na dokumencie lub null.\n- items: tablica pozycji towarowych (np. [{ name: \"p\u0142yty OSB\", quantity: null, unit: null }] lub [{ name: \"paca hydroch\u0142onna\", quantity: 2, unit: \"szt\" }]).\n- is_repair_expense: boolean \u2014 true WY\u0141\u0104CZNIE wtedy, gdy kierowca wspomina o naprawie, wymianie uszkodzonego/zepsutego sprz\u0119tu, cz\u0119\u015Bciach serwisowych lub zwrocie uszkodzonej rzeczy z budowy (np. \"do zwr\u00F3conej uszkodzonej lampy z budowy\", \"cz\u0119\u015Bci do naprawy rozdzielni\"), w przeciwnym razie false.\n- purpose_note: zwi\u0119z\u0142e podsumowanie celu/powodu zakupu (je\u015Bli kierowca poda\u0142 kontekst naprawy/u\u017Cycia), inaczej null."),
                    });
                    return [4 /*yield*/, (0, gemini_retry_1.generateContentWithRetry)(ai, {
                            model: 'gemini-2.5-flash',
                            contents: [{ role: 'user', parts: parts }],
                            config: {
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        transcript: { type: genai_1.Type.STRING },
                                        site_id: { type: genai_1.Type.STRING, nullable: true },
                                        site_hint: { type: genai_1.Type.STRING, nullable: true },
                                        site_candidates: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    id: { type: genai_1.Type.STRING },
                                                    name: { type: genai_1.Type.STRING },
                                                    location: { type: genai_1.Type.STRING, nullable: true },
                                                },
                                                required: ['id', 'name'],
                                            },
                                        },
                                        vendor_hint: { type: genai_1.Type.STRING, nullable: true },
                                        purchase_mode: { type: genai_1.Type.STRING, nullable: true },
                                        wz_ref: { type: genai_1.Type.STRING, nullable: true },
                                        declared_line_count: { type: genai_1.Type.INTEGER, nullable: true },
                                        is_repair_expense: { type: genai_1.Type.BOOLEAN },
                                        purpose_note: { type: genai_1.Type.STRING, nullable: true },
                                        items: {
                                            type: genai_1.Type.ARRAY,
                                            items: {
                                                type: genai_1.Type.OBJECT,
                                                properties: {
                                                    name: { type: genai_1.Type.STRING },
                                                    quantity: { type: genai_1.Type.NUMBER, nullable: true },
                                                    unit: { type: genai_1.Type.STRING, nullable: true },
                                                },
                                                required: ['name'],
                                            },
                                        },
                                    },
                                    required: ['transcript', 'items'],
                                },
                            },
                        }, { label: 'driver-wizard-parse' })];
                case 7:
                    response = _c.sent();
                    parsed = JSON.parse(response.text || '{}');
                    resolvedSiteId_1 = parsed.site_id ? String(parsed.site_id).trim() : null;
                    resolvedSiteHint = parsed.site_hint ? String(parsed.site_hint).trim() : null;
                    siteCandidates = [];
                    if (Array.isArray(parsed.site_candidates)) {
                        siteCandidates = parsed.site_candidates
                            .map(function (c) { return activeSites_1.find(function (s) { return s.id === (c === null || c === void 0 ? void 0 : c.id); }); })
                            .filter(function (s) { return Boolean(s); });
                    }
                    if (resolvedSiteId_1) {
                        foundSite = activeSites_1.find(function (s) { return s.id === resolvedSiteId_1; });
                        if (foundSite) {
                            resolvedSiteHint = foundSite.name;
                            siteCandidates = [];
                        }
                        else {
                            resolvedSiteId_1 = null;
                        }
                    }
                    // Deterministyczny fallback przez matchSiteFromHint, gdy brak pewnego site_id ale jest site_hint
                    if (!resolvedSiteId_1 && resolvedSiteHint && activeSites_1.length > 0 && siteCandidates.length === 0) {
                        deterministic = (0, site_matcher_1.matchSiteFromHint)(resolvedSiteHint, activeSites_1);
                        if (deterministic.status === 'MATCHED' && deterministic.matchedSiteId) {
                            resolvedSiteId_1 = deterministic.matchedSiteId;
                            resolvedSiteHint = deterministic.matchedSiteName;
                        }
                        else if (deterministic.status === 'AMBIGUOUS' && deterministic.candidates.length > 1) {
                            siteCandidates = deterministic.candidates.map(function (c) { return ({
                                id: c.id,
                                name: c.name,
                                location: c.location,
                            }); });
                        }
                    }
                    // Jeśli nadal mamy 2+ kandydatów, wymuś site_id = null
                    if (siteCandidates.length > 1) {
                        resolvedSiteId_1 = null;
                    }
                    mode = parsed.purchase_mode === 'DIRECT_KSEF' || parsed.purchase_mode === 'WZ_DELIVERY'
                        ? parsed.purchase_mode
                        : (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.purchase_mode) || null;
                    vendorHint = (parsed.vendor_hint ? String(parsed.vendor_hint).trim() : null) ||
                        (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.vendor_hint) ||
                        null;
                    wzRef = (parsed.wz_ref ? String(parsed.wz_ref).trim().toUpperCase() : null) ||
                        (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.wz_ref) ||
                        null;
                    declaredLineCount = typeof parsed.declared_line_count === 'number' && parsed.declared_line_count > 0
                        ? parsed.declared_line_count
                        : typeof (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.declared_line_count) === 'number' && currentDraft_1.declared_line_count > 0
                            ? currentDraft_1.declared_line_count
                            : null;
                    rawItems = Array.isArray(parsed.items)
                        ? parsed.items
                            .filter(function (it) { return it && typeof it.name === 'string' && it.name.trim().length > 0; })
                            .map(function (it) { return ({
                            name: String(it.name).trim(),
                            quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) && it.quantity > 0 ? it.quantity : null,
                            unit: typeof it.unit === 'string' && it.unit.trim().length > 0 ? it.unit.trim() : null,
                        }); })
                        : [];
                    // Scalanie z currentDraft jeśli to FOLLOWUP i Gemini pominęło istniejące pola
                    if (step === 'FOLLOWUP' && currentDraft_1) {
                        if (!resolvedSiteId_1 && siteCandidates.length === 0 && currentDraft_1.site_id) {
                            prevSite = activeSites_1.find(function (s) { return s.id === (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.site_id); });
                            if (prevSite) {
                                resolvedSiteId_1 = prevSite.id;
                                resolvedSiteHint = prevSite.name;
                            }
                        }
                        if (!resolvedSiteHint && currentDraft_1.site_hint) {
                            resolvedSiteHint = currentDraft_1.site_hint;
                        }
                    }
                    finalItems = rawItems.length > 0
                        ? rawItems
                        : Array.isArray(currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.items)
                            ? currentDraft_1.items
                            : [];
                    transcript = (parsed.transcript || text || '').trim();
                    missingFields = [];
                    if ((!resolvedSiteId_1 && !resolvedSiteHint) || siteCandidates.length > 1) {
                        missingFields.push('site');
                    }
                    if (!vendorHint) {
                        missingFields.push('vendor');
                    }
                    if (!mode) {
                        missingFields.push('purchase_mode');
                    }
                    if (finalItems.length === 0) {
                        missingFields.push('items_hint');
                    }
                    isRepairExpense = Boolean(parsed.is_repair_expense) || Boolean(currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.is_repair_expense);
                    purposeNote = (parsed.purpose_note ? String(parsed.purpose_note).trim() : null) ||
                        (currentDraft_1 === null || currentDraft_1 === void 0 ? void 0 : currentDraft_1.purpose_note) ||
                        null;
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            transcript: transcript,
                            site_id: resolvedSiteId_1,
                            site_hint: resolvedSiteHint,
                            site_candidates: siteCandidates,
                            vendor_hint: vendorHint,
                            purchase_mode: mode,
                            wz_ref: wzRef,
                            declared_line_count: declaredLineCount,
                            items: finalItems,
                            missing_fields: missingFields,
                            is_repair_expense: isRepairExpense,
                            purpose_note: purposeNote,
                        })];
                case 8:
                    error_1 = _c.sent();
                    console.error('[driver-wizard-parse] Błąd:', error_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, error: (error_1 === null || error_1 === void 0 ? void 0 : error_1.message) || 'Błąd analizy wypowiedzi kierowcy.' }, { status: 500 })];
                case 9: return [2 /*return*/];
            }
        });
    });
}
