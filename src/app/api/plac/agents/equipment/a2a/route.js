"use strict";
// src/app/api/plac/agents/equipment/a2a/route.ts
// Agent Sprzętu i Magazynu — Serwer A2A (Google Agent-to-Agent Protocol)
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
var server_1 = require("next/server");
var genai_1 = require("@google/genai");
var admin_1 = require("@/lib/firebase/admin");
var sdk_1 = require("@a2a-js/sdk");
var a2aHelper_1 = require("@/lib/agents/a2aHelper");
var ai = new genai_1.GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});
exports.maxDuration = 60;
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, userMessage, extraction, queryParams, term_1, invNr_1, targetLoc_1, sitesMap_1, sitesSnap, e_1, invSnap, matchedItems_1, speechReply, it, locStr, total, top_1, locStr, taskId, task, error_1, task;
        var _a, _b, _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    _f.trys.push([0, 8, , 9]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _f.sent();
                    userMessage = ((_c = (_b = (_a = body.message) === null || _a === void 0 ? void 0 : _a.parts) === null || _b === void 0 ? void 0 : _b[0]) === null || _c === void 0 ? void 0 : _c.text) || body.userMessage || '';
                    if (!userMessage) {
                        return [2 /*return*/, server_1.NextResponse.json({ error: 'Brak treści wiadomości' }, { status: 400 })];
                    }
                    return [4 /*yield*/, ai.models.generateContent({
                            model: 'gemini-2.5-flash',
                            contents: [
                                {
                                    role: 'user',
                                    parts: [{ text: "Wypowied\u017A u\u017Cytkownika: \"".concat(userMessage, "\"") }]
                                }
                            ],
                            config: {
                                systemInstruction: "\nJeste\u015B analitykiem zapyta\u0144 o sprz\u0119t budowlany w firmie PESAM.\nWyodr\u0119bnij:\n- searchTerm: kluczowa nazwa szukanego narz\u0119dzia (np. \"wiertarka\", \"m\u0142otowiertarka\", \"agregat\", \"zag\u0119szczarka\", \"rusztowanie\")\n- inventoryNumber: numer magazynowy je\u015Bli pad\u0142 w wypowiedzi (np. \"61\", \"14\")\n- targetLocation: nazwa budowy je\u015Bli u\u017Cytkownik pyta o konkretn\u0105 budow\u0119 (np. \"Tuch\u00F3w\", \"Wielicka\", \"magazyn\")\n",
                                temperature: 0.1,
                                responseMimeType: 'application/json',
                                responseSchema: {
                                    type: genai_1.Type.OBJECT,
                                    properties: {
                                        searchTerm: { type: genai_1.Type.STRING },
                                        inventoryNumber: { type: genai_1.Type.STRING },
                                        targetLocation: { type: genai_1.Type.STRING }
                                    },
                                    required: ['searchTerm']
                                }
                            }
                        })];
                case 2:
                    extraction = _f.sent();
                    queryParams = JSON.parse(((_d = extraction.text) === null || _d === void 0 ? void 0 : _d.trim()) || '{}');
                    term_1 = (queryParams.searchTerm || '').toLowerCase().trim();
                    invNr_1 = (queryParams.inventoryNumber || '').trim();
                    targetLoc_1 = (queryParams.targetLocation || '').toLowerCase().trim();
                    sitesMap_1 = { MAGAZYN: 'Magazyn Główny' };
                    _f.label = 3;
                case 3:
                    _f.trys.push([3, 5, , 6]);
                    return [4 /*yield*/, admin_1.adminDb.collection('sites').limit(100).get()];
                case 4:
                    sitesSnap = _f.sent();
                    sitesSnap.docs.forEach(function (d) {
                        var _a;
                        sitesMap_1[d.id] = (((_a = d.data()) === null || _a === void 0 ? void 0 : _a.name) || '').trim();
                    });
                    return [3 /*break*/, 6];
                case 5:
                    e_1 = _f.sent();
                    console.warn('[EquipmentAgent] Błąd pobierania budów:', e_1);
                    return [3 /*break*/, 6];
                case 6: return [4 /*yield*/, admin_1.adminDb.collection('inventory').limit(250).get()];
                case 7:
                    invSnap = _f.sent();
                    matchedItems_1 = [];
                    invSnap.docs.forEach(function (doc) {
                        var data = doc.data();
                        var name = (data.name || '').toLowerCase();
                        var category = (data.category || '').toLowerCase();
                        var itemInvNr = (data.inventoryNumber || '').toString().toLowerCase();
                        var match = false;
                        if (invNr_1 && itemInvNr === invNr_1.toLowerCase()) {
                            match = true;
                        }
                        else if (term_1 && (name.includes(term_1) || category.includes(term_1))) {
                            match = true;
                        }
                        if (match) {
                            // Oblicz alokacje
                            var allocations_1 = data.allocations || {};
                            var locations_1 = [];
                            Object.keys(allocations_1).forEach(function (siteId) {
                                var qty = Number(allocations_1[siteId]) || 0;
                                if (qty > 0) {
                                    var siteName = sitesMap_1[siteId] || (siteId === 'MAGAZYN' ? 'Magazyn Główny' : siteId);
                                    locations_1.push({ siteId: siteId, siteName: siteName, qty: qty });
                                }
                            });
                            // Jeśli użytkownik pytał o konkretną lokalizację, przefiltruj
                            if (targetLoc_1) {
                                var matchesLoc = locations_1.some(function (l) { return l.siteName.toLowerCase().includes(targetLoc_1); });
                                if (!matchesLoc)
                                    return;
                            }
                            matchedItems_1.push({
                                id: doc.id,
                                name: data.name || 'Narzędzie',
                                inventoryNumber: data.inventoryNumber || '',
                                category: data.category || 'Sprzęt',
                                type: data.type || 'UNIQUE',
                                status: data.status || 'SPRAWNY',
                                locations: locations_1
                            });
                        }
                    });
                    matchedItems_1 = matchedItems_1.slice(0, 8); // Ogranicz do 8 najważniejszych kart
                    speechReply = '';
                    if (matchedItems_1.length === 0) {
                        speechReply = "Nie znalaz\u0142em sprz\u0119tu pasuj\u0105cego do zapytania \"".concat(term_1 || invNr_1, "\".");
                    }
                    else if (invNr_1 && matchedItems_1.length === 1) {
                        it = matchedItems_1[0];
                        locStr = it.locations.map(function (l) { return "".concat(l.siteName, " (").concat(l.qty, " szt.)"); }).join(', ') || 'brak na stanie';
                        speechReply = "".concat(it.name, " numer ").concat(it.inventoryNumber, " znajduje si\u0119 w lokalizacji: ").concat(locStr, ". Stan: ").concat(it.status.toLowerCase(), ".");
                    }
                    else {
                        total = matchedItems_1.length;
                        top_1 = matchedItems_1[0];
                        locStr = ((_e = top_1.locations[0]) === null || _e === void 0 ? void 0 : _e.siteName) || 'Magazyn';
                        speechReply = "Znalaz\u0142em ".concat(total, " pozycji dla \"").concat(term_1, "\". Na przyk\u0142ad ").concat(top_1.name, " jest w ").concat(locStr, ". Szczeg\u00F3\u0142y masz na ekranie.");
                    }
                    taskId = "task_equip_".concat(Date.now());
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: taskId,
                        state: sdk_1.TaskState.TASK_STATE_COMPLETED,
                        messageText: speechReply,
                        data: {
                            searchTerm: term_1,
                            totalFound: matchedItems_1.length,
                            items: matchedItems_1
                        },
                        metadata: {
                            action: 'EQUIPMENT_FOUND',
                            quickReplies: ['Pokaż magazyn główny', 'Wszystkie wiertarki']
                        }
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task)];
                case 8:
                    error_1 = _f.sent();
                    console.error('[EquipmentAgent] Błąd serwera A2A:', error_1);
                    task = (0, a2aHelper_1.buildA2ATaskResponse)({
                        taskId: "task_err_".concat(Date.now()),
                        state: sdk_1.TaskState.TASK_STATE_FAILED,
                        messageText: 'Nie udało się pobrać stanów magazynowych. Spróbuj ponownie.'
                    });
                    return [2 /*return*/, server_1.NextResponse.json(task, { status: 500 })];
                case 9: return [2 /*return*/];
            }
        });
    });
}
