"use strict";
// src/app/api/biuro/wz-semantic-search/route.ts
// Szybkie wyszukiwanie semantyczne i asortymentowe w dokumentach WZ (`reconciled_deliveries`):
// 1) Tryb ogólny (tab Dokumenty WZ): łączy wyszukiwanie tokenowo-synonimiczne z wektorami `text-embedding-004`
// 2) Tryb pozycji faktury (`INVOICE_ITEM_LOOKUP`): dla klikniętej pozycji faktury błyskawicznie
//    przeszukuje WZ dostawcy (zarówno z tej samej budowy, jak i z innych budów w razie pomyłki kierowcy)
//    i ocenia dopasowanie nazwy (Tor 1 + Tor 2 + embedding), ceny jednostkowej oraz wolnego salda.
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
var admin_1 = require("@/lib/firebase/admin");
var item_embedding_service_1 = require("@/lib/biuro/normalization/item-embedding.service");
var ksef_reconciler_1 = require("@/lib/biuro/normalization/ksef-reconciler");
var wz_search_1 = require("@/lib/biuro/wz-search");
exports.runtime = 'nodejs';
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, query, _b, mode, vendorNip, targetSiteId, targetSiteName, invoiceNumber_1, quantity, unitPrice, _c, limit, cleanQuery, sanitizedNip, delQuery, _d, delSnap, aliasSnap, deliveries, vendorAliases, textsToEmbed, _i, deliveries_1, del, _e, _f, it, _g, deliveries_2, del, _h, _j, it, embMap, queryEmbedding, scoredDeliveries, _k, deliveries_3, del, localMatched, bestScore, bestItemName, _l, _m, it, rawName, normName, tokenRaw, tokenNorm, tokenBest, rawEmb, normEmb, cosRaw, cosNorm, cosBest, prodRaw, prodNorm, prodScore, combined, top_1, candidates, targetSiteLower, _o, deliveries_4, del, delSiteId, delSiteName, isUnassignedSite, sameSite, _p, _q, it, otherAllocs, usedQty, remainingQty, rawName, normName, rawEmb, prodRaw, prodNorm, tokenBest, semSim, priceDiffPct, isNameHit, isExactPriceAndQty, matchScore, reasons, err_1;
        var _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6, _7, _8, _9, _10, _11, _12, _13, _14, _15, _16;
        return __generator(this, function (_17) {
            switch (_17.label) {
                case 0:
                    _17.trys.push([0, 4, , 5]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _17.sent();
                    _a = body, query = _a.query, _b = _a.mode, mode = _b === void 0 ? 'GENERAL' : _b, vendorNip = _a.vendorNip, targetSiteId = _a.targetSiteId, targetSiteName = _a.targetSiteName, invoiceNumber_1 = _a.invoiceNumber, quantity = _a.quantity, unitPrice = _a.unitPrice, _c = _a.limit, limit = _c === void 0 ? 20 : _c;
                    cleanQuery = (query || '').trim();
                    if (!cleanQuery) {
                        return [2 /*return*/, server_1.NextResponse.json({ success: true, deliveryIds: [], candidates: [] })];
                    }
                    sanitizedNip = (vendorNip || '').replace(/\D/g, '');
                    delQuery = sanitizedNip
                        ? admin_1.adminDb.collection('reconciled_deliveries').where('parties.vendor.nip', '==', sanitizedNip).limit(400)
                        : admin_1.adminDb.collection('reconciled_deliveries').orderBy('metadata.created_at', 'desc').limit(400);
                    return [4 /*yield*/, Promise.all([
                            delQuery.get(),
                            sanitizedNip
                                ? admin_1.adminDb
                                    .collection("vendor_catalogs/".concat(sanitizedNip, "/items"))
                                    .limit(200)
                                    .get()
                                    .catch(function () { return null; })
                                : Promise.resolve(null),
                        ])];
                case 2:
                    _d = _17.sent(), delSnap = _d[0], aliasSnap = _d[1];
                    deliveries = delSnap.docs.map(function (d) { return d.data(); });
                    vendorAliases = aliasSnap
                        ? aliasSnap.docs.map(function (d) { return d.data(); })
                        : [];
                    textsToEmbed = [cleanQuery];
                    if (mode === 'GENERAL') {
                        for (_i = 0, deliveries_1 = deliveries; _i < deliveries_1.length; _i++) {
                            del = deliveries_1[_i];
                            for (_e = 0, _f = del.items || []; _e < _f.length; _e++) {
                                it = _f[_e];
                                if (!((_s = (_r = it.raw) === null || _r === void 0 ? void 0 : _r.name_embedding) === null || _s === void 0 ? void 0 : _s.length) && ((_t = it.raw) === null || _t === void 0 ? void 0 : _t.name)) {
                                    textsToEmbed.push(it.raw.name);
                                }
                                if ((_u = it.normalized) === null || _u === void 0 ? void 0 : _u.standard_name) {
                                    textsToEmbed.push(it.normalized.standard_name);
                                }
                            }
                        }
                    }
                    else {
                        for (_g = 0, deliveries_2 = deliveries; _g < deliveries_2.length; _g++) {
                            del = deliveries_2[_g];
                            for (_h = 0, _j = del.items || []; _h < _j.length; _h++) {
                                it = _j[_h];
                                if (!((_w = (_v = it.raw) === null || _v === void 0 ? void 0 : _v.name_embedding) === null || _w === void 0 ? void 0 : _w.length) && ((_x = it.raw) === null || _x === void 0 ? void 0 : _x.name)) {
                                    textsToEmbed.push(it.raw.name);
                                }
                            }
                        }
                    }
                    return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)(textsToEmbed.slice(0, 120))];
                case 3:
                    embMap = _17.sent();
                    queryEmbedding = embMap.get(cleanQuery) || null;
                    if (mode === 'GENERAL') {
                        scoredDeliveries = [];
                        for (_k = 0, deliveries_3 = deliveries; _k < deliveries_3.length; _k++) {
                            del = deliveries_3[_k];
                            localMatched = (0, wz_search_1.doesWzMatchLocalQuery)(del, cleanQuery);
                            bestScore = localMatched ? 0.85 : 0;
                            bestItemName = void 0;
                            for (_l = 0, _m = del.items || []; _l < _m.length; _l++) {
                                it = _m[_l];
                                rawName = ((_y = it.raw) === null || _y === void 0 ? void 0 : _y.name) || '';
                                normName = ((_z = it.normalized) === null || _z === void 0 ? void 0 : _z.standard_name) || '';
                                tokenRaw = (0, wz_search_1.scoreTextMatchForLookup)(cleanQuery, rawName);
                                tokenNorm = (0, wz_search_1.scoreTextMatchForLookup)(cleanQuery, normName);
                                tokenBest = Math.max(tokenRaw.tokenOverlapRatio, tokenNorm.tokenOverlapRatio);
                                rawEmb = ((_1 = (_0 = it.raw) === null || _0 === void 0 ? void 0 : _0.name_embedding) === null || _1 === void 0 ? void 0 : _1.length) ? it.raw.name_embedding : embMap.get(rawName.trim());
                                normEmb = embMap.get(normName.trim());
                                cosRaw = (0, item_embedding_service_1.cosineSimilarity)(queryEmbedding, rawEmb);
                                cosNorm = (0, item_embedding_service_1.cosineSimilarity)(queryEmbedding, normEmb);
                                cosBest = Math.max(cosRaw, cosNorm);
                                prodRaw = (0, ksef_reconciler_1.scoreProductNameMatch)(cleanQuery, rawName, vendorAliases, queryEmbedding, rawEmb);
                                prodNorm = (0, ksef_reconciler_1.scoreProductNameMatch)(cleanQuery, normName, vendorAliases, queryEmbedding, normEmb);
                                prodScore = Math.max(prodRaw.matched ? prodRaw.score / 1000 : 0, prodNorm.matched ? prodNorm.score / 1000 : 0);
                                combined = Math.max(tokenBest * 0.9, cosBest, prodScore);
                                if (combined > bestScore) {
                                    bestScore = combined;
                                    bestItemName = normName || rawName;
                                }
                            }
                            if (localMatched || bestScore >= 0.62) {
                                scoredDeliveries.push({
                                    id: del.reconciliation_id,
                                    score: Math.round(bestScore * 100),
                                    matchedItemName: bestItemName,
                                });
                            }
                        }
                        scoredDeliveries.sort(function (a, b) { return b.score - a.score; });
                        top_1 = scoredDeliveries.slice(0, Math.max(1, limit));
                        return [2 /*return*/, server_1.NextResponse.json({
                                success: true,
                                deliveryIds: top_1.map(function (t) { return t.id; }),
                                matches: top_1,
                            })];
                    }
                    candidates = [];
                    targetSiteLower = (targetSiteName || '').trim().toLowerCase();
                    for (_o = 0, deliveries_4 = deliveries; _o < deliveries_4.length; _o++) {
                        del = deliveries_4[_o];
                        delSiteId = ((_2 = del.parties) === null || _2 === void 0 ? void 0 : _2.target_site_id) || null;
                        delSiteName = ((_3 = del.parties) === null || _3 === void 0 ? void 0 : _3.target_site) || 'Nie przypisano';
                        isUnassignedSite = !delSiteId;
                        sameSite = Boolean((targetSiteId && delSiteId === targetSiteId) ||
                            (!targetSiteId && targetSiteLower && delSiteName.toLowerCase() === targetSiteLower));
                        for (_p = 0, _q = del.items || []; _p < _q.length; _p++) {
                            it = _q[_p];
                            otherAllocs = (it.invoice_allocations || []).filter(function (a) { return !invoiceNumber_1 || a.invoice_number !== invoiceNumber_1; });
                            usedQty = otherAllocs.reduce(function (s, a) { return s + (Number(a.quantity) || 0); }, 0);
                            remainingQty = Math.max(0, Math.round((it.raw.quantity - usedQty) * 1000) / 1000);
                            rawName = ((_4 = it.raw) === null || _4 === void 0 ? void 0 : _4.name) || '';
                            normName = ((_5 = it.normalized) === null || _5 === void 0 ? void 0 : _5.standard_name) || rawName;
                            rawEmb = ((_7 = (_6 = it.raw) === null || _6 === void 0 ? void 0 : _6.name_embedding) === null || _7 === void 0 ? void 0 : _7.length) ? it.raw.name_embedding : embMap.get(rawName.trim());
                            prodRaw = (0, ksef_reconciler_1.scoreProductNameMatch)(cleanQuery, rawName, vendorAliases, queryEmbedding, rawEmb);
                            prodNorm = (0, ksef_reconciler_1.scoreProductNameMatch)(cleanQuery, normName, vendorAliases, queryEmbedding, rawEmb);
                            tokenBest = Math.max((0, wz_search_1.scoreTextMatchForLookup)(cleanQuery, rawName).tokenOverlapRatio, (0, wz_search_1.scoreTextMatchForLookup)(cleanQuery, normName).tokenOverlapRatio);
                            semSim = (0, item_embedding_service_1.cosineSimilarity)(queryEmbedding, rawEmb);
                            priceDiffPct = typeof unitPrice === 'number' && unitPrice > 0 && it.raw.unit_price_net > 0
                                ? Math.round((Math.abs(it.raw.unit_price_net - unitPrice) / unitPrice) * 1000) / 10
                                : null;
                            isNameHit = prodRaw.matched || prodNorm.matched || tokenBest >= 0.5 || semSim >= 0.65;
                            isExactPriceAndQty = priceDiffPct !== null &&
                                priceDiffPct <= 2 &&
                                typeof quantity === 'number' &&
                                quantity > 0 &&
                                remainingQty >= quantity * 0.99;
                            if (!isNameHit && !isExactPriceAndQty)
                                continue;
                            matchScore = Math.max(prodRaw.matched ? prodRaw.score : 0, prodNorm.matched ? prodNorm.score : 0, Math.round(tokenBest * 750), Math.round(semSim * 650));
                            reasons = [];
                            if (prodRaw.matched || prodNorm.matched) {
                                reasons.push('Zgodna nazwa');
                            }
                            else if (semSim >= 0.65) {
                                reasons.push("Semantycznie ".concat(Math.round(semSim * 100), "%"));
                            }
                            else if (tokenBest >= 0.5) {
                                reasons.push('Zgodne słowa kluczowe');
                            }
                            if (priceDiffPct !== null && priceDiffPct <= 2) {
                                matchScore += 180;
                                reasons.push("Cena zgodna (".concat(it.raw.unit_price_net.toFixed(2), " z\u0142)"));
                            }
                            else if (priceDiffPct !== null && priceDiffPct <= 5) {
                                matchScore += 80;
                            }
                            if (remainingQty > 0.001) {
                                matchScore += 120;
                                if (typeof quantity === 'number' && quantity > 0 && Math.abs(remainingQty - quantity) <= 0.01) {
                                    matchScore += 120;
                                    reasons.push("Dok\u0142adna ilo\u015B\u0107 (".concat(remainingQty, " ").concat(it.raw.unit, ")"));
                                }
                                else {
                                    reasons.push("Wolne: ".concat(remainingQty, " ").concat(it.raw.unit));
                                }
                            }
                            else {
                                matchScore -= 400;
                                reasons.push('Już w pełni rozliczone');
                            }
                            if (sameSite) {
                                matchScore += 150;
                            }
                            else if (isUnassignedSite) {
                                matchScore += 60;
                            }
                            candidates.push({
                                reconciliation_id: del.reconciliation_id,
                                wz_number: ((_8 = del.metadata) === null || _8 === void 0 ? void 0 : _8.source_wz_id) || del.reconciliation_id,
                                document_date: ((_9 = del.metadata) === null || _9 === void 0 ? void 0 : _9.document_date) || (((_10 = del.metadata) === null || _10 === void 0 ? void 0 : _10.created_at) || '').slice(0, 10) || null,
                                vendor_name: ((_12 = (_11 = del.parties) === null || _11 === void 0 ? void 0 : _11.vendor) === null || _12 === void 0 ? void 0 : _12.name) || '',
                                vendor_nip: ((_14 = (_13 = del.parties) === null || _13 === void 0 ? void 0 : _13.vendor) === null || _14 === void 0 ? void 0 : _14.nip) || '',
                                target_site_id: delSiteId,
                                target_site: delSiteName,
                                site_resolution_source: ((_15 = del.parties) === null || _15 === void 0 ? void 0 : _15.site_resolution_source) || null,
                                driver_verdict: ((_16 = del.driver_audit) === null || _16 === void 0 ? void 0 : _16.verdict_reason) || null,
                                lp: it.lp,
                                raw_name: rawName,
                                normalized_name: normName,
                                unit: it.raw.unit,
                                raw_qty: it.raw.quantity,
                                remaining_qty: remainingQty,
                                unit_price_net: it.raw.unit_price_net,
                                same_site: sameSite,
                                is_unassigned_site: isUnassignedSite,
                                match_score: matchScore,
                                semantic_similarity: Math.round(semSim * 100),
                                price_diff_pct: priceDiffPct,
                                match_reasons: reasons,
                            });
                        }
                    }
                    candidates.sort(function (a, b) { return b.match_score - a.match_score; });
                    return [2 /*return*/, server_1.NextResponse.json({
                            success: true,
                            candidates: candidates.slice(0, Math.max(1, limit)),
                        })];
                case 4:
                    err_1 = _17.sent();
                    console.error('[API /api/biuro/wz-semantic-search POST] Error:', err_1);
                    return [2 /*return*/, server_1.NextResponse.json({ success: false, deliveryIds: [], candidates: [], error: (err_1 === null || err_1 === void 0 ? void 0 : err_1.message) || 'Błąd wyszukiwania WZ.' }, { status: 500 })];
                case 5: return [2 /*return*/];
            }
        });
    });
}
