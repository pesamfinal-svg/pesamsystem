"use strict";
// src/lib/biuro/ingestion/workers/ksef.agent.ts
//
// Agent KSeF (Strukturalny)
// Parsuje oficjalne pliki XML faktur KSeF (FA_VAT / FA(1) / FA(2)).
// Deterministyczny, bez halucynacji AI, koszt: 0 zł, czas: ~5 ms.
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
exports.KsefWorkerAgent = void 0;
var fast_xml_parser_1 = require("fast-xml-parser");
var KsefWorkerAgent = /** @class */ (function () {
    function KsefWorkerAgent() {
    }
    KsefWorkerAgent.process = function (buffer, fileName) {
        return __awaiter(this, void 0, void 0, function () {
            var startTime, rawContent, json, executionTimeMs_1, xmlContent, parser, parsed, root, naglowek, podmiot1, podmiot2, fa, rawWiersze, wierszeArray, items, totalNet, totalVat, totalGross, executionTimeMs;
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t;
            return __generator(this, function (_u) {
                startTime = performance.now();
                rawContent = buffer.toString('utf-8').trim();
                // ── OBSŁUGA JSON (Format KSeF API / Canonical Payload do testów) ──
                if (rawContent.startsWith('{')) {
                    try {
                        json = JSON.parse(rawContent);
                        executionTimeMs_1 = Math.round((performance.now() - startTime) * 100) / 100;
                        // Jeśli to już zunifikowany Canonical Ingest Payload (jak z testów lub KSeF API)
                        if (json.document && json.items) {
                            return [2 /*return*/, {
                                    meta: {
                                        ingest_id: ((_a = json.meta) === null || _a === void 0 ? void 0 : _a.ingest_id) || "ING-JSON-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000)),
                                        timestamp: ((_b = json.meta) === null || _b === void 0 ? void 0 : _b.timestamp) || new Date().toISOString(),
                                        source_type: ((_c = json.meta) === null || _c === void 0 ? void 0 : _c.source_type) || 'KSEF_JSON',
                                        processed_by_agent: 'Agent-KSeF',
                                        fallback_occurred: false,
                                        cost_usd: 0.0,
                                        confidence_score: 1.0,
                                        execution_time_ms: executionTimeMs_1
                                    },
                                    document: {
                                        type: json.document.type || 'WZ',
                                        number: json.document.number || fileName,
                                        issue_date: json.document.issue_date || null,
                                        seller: {
                                            name: ((_d = json.document.seller) === null || _d === void 0 ? void 0 : _d.name) || null,
                                            nip: ((_f = (_e = json.document.seller) === null || _e === void 0 ? void 0 : _e.nip) === null || _f === void 0 ? void 0 : _f.replace(/\D/g, '')) || null
                                        },
                                        buyer: {
                                            name: ((_g = json.document.buyer) === null || _g === void 0 ? void 0 : _g.name) || null,
                                            nip: ((_j = (_h = json.document.buyer) === null || _h === void 0 ? void 0 : _h.nip) === null || _j === void 0 ? void 0 : _j.replace(/\D/g, '')) || null
                                        },
                                        target_site_hint: json.document.target_site_hint || null
                                    },
                                    items: (json.items || []).map(function (it, index) {
                                        var _a, _b, _c;
                                        return ({
                                            lp: it.lp || index + 1,
                                            raw_name: it.raw_name || it.name || "Pozycja ".concat(index + 1),
                                            quantity: typeof it.quantity === 'number' ? it.quantity : parseFloat(String(it.quantity || 1)),
                                            raw_unit: it.raw_unit || it.unit || 'szt',
                                            unit_price_net: (_a = it.unit_price_net) !== null && _a !== void 0 ? _a : null,
                                            total_net: (_b = it.total_net) !== null && _b !== void 0 ? _b : null,
                                            vat_rate: (_c = it.vat_rate) !== null && _c !== void 0 ? _c : null
                                        });
                                    }),
                                    totals: {
                                        total_net: (_l = (_k = json.totals) === null || _k === void 0 ? void 0 : _k.total_net) !== null && _l !== void 0 ? _l : null,
                                        total_vat: (_o = (_m = json.totals) === null || _m === void 0 ? void 0 : _m.total_vat) !== null && _o !== void 0 ? _o : null,
                                        total_gross: (_q = (_p = json.totals) === null || _p === void 0 ? void 0 : _p.total_gross) !== null && _q !== void 0 ? _q : null,
                                        currency: (((_r = json.totals) === null || _r === void 0 ? void 0 : _r.currency) || 'PLN')
                                    }
                                }];
                        }
                    }
                    catch (e) {
                        console.warn('[KsefWorkerAgent] Nie udało się sparsować jako JSON, próba XML...', e);
                    }
                }
                xmlContent = rawContent;
                parser = new fast_xml_parser_1.XMLParser({
                    ignoreAttributes: false,
                    attributeNamePrefix: '@_',
                    trimValues: true,
                    parseTagValue: true
                });
                parsed = parser.parse(xmlContent);
                root = parsed.Faktura || parsed['ns2:Faktura'] || parsed['crd:Faktura'] || parsed;
                naglowek = root.Naglowek || {};
                podmiot1 = ((_s = root.Podmiot1) === null || _s === void 0 ? void 0 : _s.DaneIdentyfikacyjne) || {};
                podmiot2 = ((_t = root.Podmiot2) === null || _t === void 0 ? void 0 : _t.DaneIdentyfikacyjne) || {};
                fa = root.Fa || {};
                rawWiersze = fa.FaWiersz;
                wierszeArray = Array.isArray(rawWiersze)
                    ? rawWiersze
                    : rawWiersze ? [rawWiersze] : [];
                items = wierszeArray.map(function (w, index) {
                    var quantity = typeof w.P_8B === 'number' ? w.P_8B : parseFloat(String(w.P_8B || '1').replace(',', '.'));
                    var unitPrice = typeof w.P_9A === 'number' ? w.P_9A : parseFloat(String(w.P_9A || '0').replace(',', '.'));
                    var totalNet = typeof w.P_11 === 'number' ? w.P_11 : parseFloat(String(w.P_11 || '0').replace(',', '.'));
                    var vatRateStr = String(w.P_12 || '23').replace('%', '').trim();
                    var vatRate = isNaN(parseInt(vatRateStr)) ? 23 : parseInt(vatRateStr);
                    return {
                        lp: w.NrWierszaFa || index + 1,
                        raw_name: String(w.P_7 || "Pozycja ".concat(index + 1)),
                        quantity: isNaN(quantity) ? 1 : quantity,
                        raw_unit: String(w.P_8A || 'szt'),
                        unit_price_net: isNaN(unitPrice) ? null : unitPrice,
                        total_net: isNaN(totalNet) ? null : totalNet,
                        vat_rate: vatRate
                    };
                });
                totalNet = typeof fa.P_13_1 === 'number' ? fa.P_13_1 : parseFloat(String(fa.P_13_1 || '0').replace(',', '.'));
                totalVat = typeof fa.P_14_1 === 'number' ? fa.P_14_1 : parseFloat(String(fa.P_14_1 || '0').replace(',', '.'));
                totalGross = typeof fa.P_15 === 'number' ? fa.P_15 : parseFloat(String(fa.P_15 || '0').replace(',', '.'));
                executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
                return [2 /*return*/, {
                        meta: {
                            ingest_id: "ING-KSEF-".concat(Date.now(), "-").concat(Math.floor(Math.random() * 1000)),
                            timestamp: new Date().toISOString(),
                            source_type: 'KSEF_XML',
                            processed_by_agent: 'Agent-KSeF',
                            fallback_occurred: false,
                            cost_usd: 0.0,
                            confidence_score: 1.0,
                            execution_time_ms: executionTimeMs
                        },
                        document: {
                            type: 'FAKTURA',
                            number: fa.P_2 ? String(fa.P_2) : fileName,
                            issue_date: fa.P_1 ? String(fa.P_1).slice(0, 10) : null,
                            seller: {
                                name: podmiot1.PelnaNazwa || podmiot1.NazwaHandlowa || null,
                                nip: podmiot1.NIP ? String(podmiot1.NIP).replace(/\D/g, '') : null
                            },
                            buyer: {
                                name: podmiot2.PelnaNazwa || podmiot2.NazwaHandlowa || null,
                                nip: podmiot2.NIP ? String(podmiot2.NIP).replace(/\D/g, '') : null
                            },
                            target_site_hint: fa.P_19 ? String(fa.P_19) : null
                        },
                        items: items,
                        totals: {
                            total_net: isNaN(totalNet) ? null : totalNet,
                            total_vat: isNaN(totalVat) ? null : totalVat,
                            total_gross: isNaN(totalGross) ? null : totalGross,
                            currency: (fa.KodWaluty || 'PLN')
                        }
                    }];
            });
        });
    };
    return KsefWorkerAgent;
}());
exports.KsefWorkerAgent = KsefWorkerAgent;
