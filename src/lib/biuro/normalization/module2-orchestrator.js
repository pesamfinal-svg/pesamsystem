"use strict";
// src/lib/biuro/normalization/module2-orchestrator.ts
//
// Główny Mózg Orkiestrujący Modułu 2 (Module 2 Orchestrator)
// Zarządza sekwencją wywołań zespołów podagentów:
// 1. VoiceAnchorMatcher (Suma kontrolna + Kotwica meldunku kierowcy)
// 2. VendorMemoryAgent (Lokalny słownik dialektów per NIP w Firestore)
// 3. DimensionalDiscoveryAgent (Odkrywanie geometrii i samouczenie)
// 4. DeterministicMathEngine (Deterministyczne bankowe przeliczenia bez LLM)
// 5. DualUnitEngine (Generowanie nienaruszalnego stanu Tor RAW + Tor NORMALIZED)
// 6. Zapis w kolekcji Firestore `reconciled_deliveries`
// Zgodny ze specyfikacją biuro-ai.md §Część 1/3 i §5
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
exports.Module2Orchestrator = void 0;
var admin_1 = require("@/lib/firebase/admin");
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var vendor_memory_agent_1 = require("./vendor-memory.agent");
var dimensional_discovery_agent_1 = require("./dimensional-discovery.agent");
var voice_anchor_matcher_1 = require("./voice-anchor.matcher");
var dual_unit_engine_1 = require("./dual-unit.engine");
var deterministic_math_engine_1 = require("./deterministic-math.engine");
var item_embedding_service_1 = require("./item-embedding.service");
var biuro_logger_1 = require("@/lib/biuro/biuro-logger");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var site_aliases_1 = require("@/lib/biuro/site-aliases");
var Module2Orchestrator = /** @class */ (function () {
    function Module2Orchestrator() {
    }
    /**
     * Główny potok wykonawczy Modułu 2
     */
    Module2Orchestrator.process = function (params) {
        return __awaiter(this, void 0, void 0, function () {
            var startTime, canonicalPayload, driverAudioNote, _a, persistToFirestore, policy, policySnap, _b, vendorNip, vendorName, buyerNip, buyerName, rawSiteHint, activeSites, sitesSnap, err_1, siteAliases, _c, siteMatch, matchedSiteId, targetSite, resolvedSiteStatus, resolvedCandidates, siteResolutionSource, siteMatchConfidence, siteMatchMethod, repPct, voiceSiteMatch, exactSite_1, isCompatibleWithAmbiguous, exactName, parsedVoice, effectiveVoiceHint, docNumForVerdict, noteTextForEmb, noteEmbMap, _d, driverNoteEmbedding, driverAudit, requiresHitlLearning, itemLookups, textsNeedingEmbedding, generatedEmbeddings, _e, reconciledItems, normNamesNeedingEmb, normEmbMap, _i, reconciledItems_1, it, stdName, rawName, emb, mathTotals, docNumber, cleanDocRef, dateStr, uniqSeed, hashNum, i, shortHash, reconciliationId, status, requireDriverNote, lowValueThreshold, isUnderThreshold, hasAudioText, financialSummary, executionTimeMs, effectiveReconciliationId, mergedDriverAudit, mergedParties, mergedSourceFile, mergedFinancialSummary, mergedItems, mergedStatus, normIncomingWz_1, existingDoc, existingSnap, recentSnap, prev_1, dupErr_1, result, err_2;
            var _this = this;
            var _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5;
            return __generator(this, function (_6) {
                switch (_6.label) {
                    case 0:
                        startTime = performance.now();
                        canonicalPayload = params.canonicalPayload, driverAudioNote = params.driverAudioNote, _a = params.persistToFirestore, persistToFirestore = _a === void 0 ? true : _a;
                        policy = params.policy;
                        if (!!policy) return [3 /*break*/, 5];
                        _6.label = 1;
                    case 1:
                        _6.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, admin_1.adminDb.doc('settings/biuro_matching_policy').get()];
                    case 2:
                        policySnap = _6.sent();
                        if (policySnap.exists) {
                            policy = policySnap.data();
                        }
                        return [3 /*break*/, 4];
                    case 3:
                        _b = _6.sent();
                        return [3 /*break*/, 4];
                    case 4:
                        if (!policy)
                            policy = matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY;
                        _6.label = 5;
                    case 5:
                        vendorNip = (canonicalPayload.document.seller.nip || '').replace(/\D/g, '');
                        vendorName = canonicalPayload.document.seller.name || 'NIEZNANY DOSTAWCA';
                        buyerNip = (canonicalPayload.document.buyer.nip || '8720004013').replace(/\D/g, '');
                        buyerName = canonicalPayload.document.buyer.name || 'PESAM SPÓŁKA Z O.O. SP. K.';
                        rawSiteHint = canonicalPayload.document.target_site_hint || '';
                        activeSites = [];
                        _6.label = 6;
                    case 6:
                        _6.trys.push([6, 8, , 9]);
                        return [4 /*yield*/, admin_1.adminDb.collection('sites').get()];
                    case 7:
                        sitesSnap = _6.sent();
                        activeSites = sitesSnap.docs.map(function (d) { return (__assign({ id: d.id }, d.data())); });
                        return [3 /*break*/, 9];
                    case 8:
                        err_1 = _6.sent();
                        console.warn('[Module2Orchestrator] Sites lookup warning:', err_1);
                        return [3 /*break*/, 9];
                    case 9:
                        if (!((_f = params.siteAliases) !== null && _f !== void 0)) return [3 /*break*/, 10];
                        _c = _f;
                        return [3 /*break*/, 12];
                    case 10: return [4 /*yield*/, (0, site_aliases_1.loadSiteAliases)()];
                    case 11:
                        _c = (_6.sent());
                        _6.label = 12;
                    case 12:
                        siteAliases = _c;
                        matchedSiteId = null;
                        targetSite = 'NIE PRZYPISANO';
                        resolvedSiteStatus = 'UNMATCHED';
                        resolvedCandidates = [];
                        siteResolutionSource = undefined;
                        siteMatchConfidence = 0;
                        siteMatchMethod = 'UNMATCHED';
                        if (params.explicitSiteId && params.explicitSiteName) {
                            siteMatch = {
                                status: 'MATCHED',
                                rawSiteHint: params.explicitSiteName,
                                matchedSiteId: params.explicitSiteId,
                                matchedSiteName: params.explicitSiteName,
                                candidates: [{ id: params.explicitSiteId, name: params.explicitSiteName }],
                                confidence: 100,
                                match_method: 'DRIVER_APP_SELECTED',
                            };
                            matchedSiteId = params.explicitSiteId;
                            targetSite = params.explicitSiteName;
                            resolvedSiteStatus = 'MATCHED';
                            resolvedCandidates = [{ id: params.explicitSiteId, name: params.explicitSiteName }];
                            siteResolutionSource = 'MANUAL';
                            siteMatchConfidence = 100;
                            siteMatchMethod = 'DRIVER_APP_SELECTED';
                        }
                        else {
                            siteMatch = (0, site_matcher_1.matchSiteFromHint)(rawSiteHint, activeSites, siteAliases);
                            matchedSiteId = siteMatch.matchedSiteId;
                            targetSite = siteMatch.matchedSiteName;
                            resolvedSiteStatus = siteMatch.status;
                            resolvedCandidates = siteMatch.candidates;
                            siteResolutionSource = siteMatch.status === 'MATCHED' ? 'DOCUMENT' : undefined;
                            siteMatchConfidence = (_g = siteMatch.confidence) !== null && _g !== void 0 ? _g : 0;
                            siteMatchMethod = (_h = siteMatch.match_method) !== null && _h !== void 0 ? _h : 'UNMATCHED';
                            if (params.usedSiteRepeater && siteMatch.status === 'MATCHED') {
                                repPct = Math.round(((_j = params.repeaterConfidence) !== null && _j !== void 0 ? _j : 0.7) * 100);
                                siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
                                siteMatchMethod = 'REPEATER';
                            }
                        }
                        if (siteMatch.status !== 'MATCHED' && driverAudioNote) {
                            voiceSiteMatch = null;
                            // 1) Najwyższy priorytet: jawnie wybrana budowa `siteId` z kreatora kierowcy
                            if (driverAudioNote.siteId) {
                                exactSite_1 = activeSites.find(function (s) { return s.id === driverAudioNote.siteId; });
                                if (exactSite_1) {
                                    isCompatibleWithAmbiguous = siteMatch.status !== 'AMBIGUOUS' ||
                                        siteMatch.candidates.length === 0 ||
                                        siteMatch.candidates.some(function (c) { return c.id === exactSite_1.id; });
                                    if (isCompatibleWithAmbiguous) {
                                        exactName = exactSite_1.name || exactSite_1.id;
                                        voiceSiteMatch = {
                                            status: 'MATCHED',
                                            rawSiteHint: driverAudioNote.siteHint || exactName,
                                            matchedSiteId: exactSite_1.id,
                                            matchedSiteName: exactName,
                                            candidates: [{ id: exactSite_1.id, name: exactName, location: exactSite_1.location }],
                                            confidence: 100,
                                            match_method: 'EXACT',
                                        };
                                    }
                                }
                            }
                            // 2) Fallback: `siteHint` z kreatora lub parsowanie z tekstu nagrania
                            if (!voiceSiteMatch) {
                                parsedVoice = driverAudioNote.text
                                    ? voice_anchor_matcher_1.VoiceAnchorMatcher.parseDeclaration(driverAudioNote.text)
                                    : {};
                                effectiveVoiceHint = driverAudioNote.siteHint || parsedVoice.siteHint;
                                if (effectiveVoiceHint) {
                                    if (siteMatch.status === 'AMBIGUOUS' && siteMatch.candidates.length > 0) {
                                        voiceSiteMatch = (0, site_matcher_1.matchSiteFromHint)(effectiveVoiceHint, siteMatch.candidates, siteAliases);
                                        if (voiceSiteMatch.status !== 'MATCHED') {
                                            voiceSiteMatch = (0, site_matcher_1.matchSiteFromHint)(effectiveVoiceHint, activeSites, siteAliases);
                                        }
                                    }
                                    else {
                                        voiceSiteMatch = (0, site_matcher_1.matchSiteFromHint)(effectiveVoiceHint, activeSites, siteAliases);
                                    }
                                }
                            }
                            if (voiceSiteMatch && voiceSiteMatch.status === 'MATCHED') {
                                matchedSiteId = voiceSiteMatch.matchedSiteId;
                                targetSite = voiceSiteMatch.matchedSiteName;
                                resolvedSiteStatus = 'MATCHED';
                                resolvedCandidates = voiceSiteMatch.candidates;
                                siteResolutionSource = 'DRIVER_VOICE_ANCHOR';
                                siteMatchConfidence = 100;
                                siteMatchMethod = 'DRIVER_VOICE_ANCHOR';
                            }
                        }
                        docNumForVerdict = canonicalPayload.document.number || 'brak';
                        noteTextForEmb = (params.driverNoteComment || (driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.text) || '').trim();
                        if (!noteTextForEmb) return [3 /*break*/, 14];
                        return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)([noteTextForEmb])];
                    case 13:
                        _d = _6.sent();
                        return [3 /*break*/, 15];
                    case 14:
                        _d = null;
                        _6.label = 15;
                    case 15:
                        noteEmbMap = _d;
                        driverNoteEmbedding = noteEmbMap === null || noteEmbMap === void 0 ? void 0 : noteEmbMap.get(noteTextForEmb);
                        driverAudit = params.driverConfirmedPhoto
                            ? __assign(__assign({ verification_method: 'DRIVER_APP_PHOTO_CONFIRMED', is_physically_confirmed: true, declared_line_count: canonicalPayload.items.length, actual_line_count: canonicalPayload.items.length, line_count_matched: true, anchor_quantity_matched: true, driver_audio_text: (driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.text) || params.driverNoteComment || undefined, driver_note_comment: params.driverNoteComment || null }, (driverNoteEmbedding ? { driver_note_embedding: driverNoteEmbedding } : {})), { verdict_reason: "\u2705 AUTO_VERIFIED: Dokument sfotografowany i zatwierdzony przez kierowc\u0119 w aplikacji (Nr WZ: ".concat(docNumForVerdict, ")."), driver_name: (driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.driverName) || 'Kierowca' }) : voice_anchor_matcher_1.VoiceAnchorMatcher.verify({
                            driverText: (driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.text) || '',
                            driverAudioRef: driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.audioRef,
                            driverName: driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.driverName,
                            wzItems: canonicalPayload.items.map(function (it) { return ({
                                lp: it.lp,
                                name: it.raw_name,
                                quantity: it.quantity,
                                unit: it.raw_unit,
                            }); }),
                            wzVendorName: vendorName,
                            wzVendorNip: vendorNip,
                            wzTargetSite: targetSite,
                            wzSiteMatchStatus: resolvedSiteStatus,
                            wzSiteCandidates: resolvedCandidates,
                            policy: policy,
                        });
                        requiresHitlLearning = false;
                        return [4 /*yield*/, Promise.all(canonicalPayload.items.map(function (rawItem) { return __awaiter(_this, void 0, void 0, function () {
                                var vendorRule;
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0: return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.lookupItem(vendorNip, rawItem.raw_name)];
                                        case 1:
                                            vendorRule = _a.sent();
                                            return [2 /*return*/, { rawItem: rawItem, vendorRule: vendorRule }];
                                    }
                                });
                            }); }))];
                    case 16:
                        itemLookups = _6.sent();
                        textsNeedingEmbedding = itemLookups
                            .filter(function (entry) { var _a, _b; return !((_b = (_a = entry.vendorRule) === null || _a === void 0 ? void 0 : _a.name_embedding) === null || _b === void 0 ? void 0 : _b.length); })
                            .map(function (entry) { return entry.rawItem.raw_name; });
                        if (!(textsNeedingEmbedding.length > 0)) return [3 /*break*/, 18];
                        return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)(textsNeedingEmbedding)];
                    case 17:
                        _e = _6.sent();
                        return [3 /*break*/, 19];
                    case 18:
                        _e = new Map();
                        _6.label = 19;
                    case 19:
                        generatedEmbeddings = _e;
                        return [4 /*yield*/, Promise.all(itemLookups.map(function (_a) { return __awaiter(_this, [_a], void 0, function (_b) {
                                var discoveredGeometry, itemEmbedding, minConf;
                                var _c, _d;
                                var rawItem = _b.rawItem, vendorRule = _b.vendorRule;
                                return __generator(this, function (_e) {
                                    switch (_e.label) {
                                        case 0:
                                            discoveredGeometry = null;
                                            itemEmbedding = (vendorRule === null || vendorRule === void 0 ? void 0 : vendorRule.name_embedding) || generatedEmbeddings.get(rawItem.raw_name.trim());
                                            if (!!vendorRule) return [3 /*break*/, 4];
                                            return [4 /*yield*/, dimensional_discovery_agent_1.DimensionalDiscoveryAgent.discover({
                                                    rawName: rawItem.raw_name,
                                                    rawUnit: rawItem.raw_unit,
                                                    vendorNip: vendorNip,
                                                })];
                                        case 1:
                                            discoveredGeometry = _e.sent();
                                            minConf = (_d = (_c = policy === null || policy === void 0 ? void 0 : policy.auto_learning) === null || _c === void 0 ? void 0 : _c.confidence_threshold) !== null && _d !== void 0 ? _d : 0.95;
                                            if (!(discoveredGeometry.confidence_score >= minConf && vendorNip)) return [3 /*break*/, 3];
                                            return [4 /*yield*/, vendor_memory_agent_1.VendorMemoryAgent.saveLearnedRule(__assign(__assign({ vendor_nip: vendorNip, vendor_raw_name: rawItem.raw_name, clean_lookup_key: vendor_memory_agent_1.VendorMemoryAgent.cleanKey(rawItem.raw_name), vendor_invoiced_unit: rawItem.raw_unit, canonical_product_id: discoveredGeometry.canonical_product_id, canonical_name: discoveredGeometry.canonical_name, pesam_accounting_unit: discoveredGeometry.pesam_accounting_unit, conversion_rule: discoveredGeometry.conversion_rule }, (itemEmbedding ? { name_embedding: itemEmbedding } : {})), { confidence_score: discoveredGeometry.confidence_score, learned_source: 'AUTO_GEOMETRY_DISCOVERY', usage_count: 1, last_used_at: new Date().toISOString() }), vendorName)];
                                        case 2:
                                            _e.sent();
                                            return [3 /*break*/, 4];
                                        case 3:
                                            if (discoveredGeometry.confidence_score < minConf) {
                                                requiresHitlLearning = true;
                                            }
                                            _e.label = 4;
                                        case 4: return [2 /*return*/, dual_unit_engine_1.DualUnitEngine.processItem({
                                                raw: __assign(__assign({}, rawItem), (itemEmbedding ? { name_embedding: itemEmbedding } : {})),
                                                vendorRule: vendorRule,
                                                discoveredGeometry: discoveredGeometry,
                                            })];
                                    }
                                });
                            }); }))];
                    case 20:
                        reconciledItems = _6.sent();
                        normNamesNeedingEmb = reconciledItems
                            .map(function (it) { var _a, _b; return (_b = (_a = it.normalized) === null || _a === void 0 ? void 0 : _a.standard_name) === null || _b === void 0 ? void 0 : _b.trim(); })
                            .filter(function (name) { return Boolean(name); })
                            .filter(function (name, idx) { var _a, _b, _c; return name !== ((_c = (_b = (_a = reconciledItems[idx]) === null || _a === void 0 ? void 0 : _a.raw) === null || _b === void 0 ? void 0 : _b.name) === null || _c === void 0 ? void 0 : _c.trim()); });
                        if (!(normNamesNeedingEmb.length > 0)) return [3 /*break*/, 22];
                        return [4 /*yield*/, (0, item_embedding_service_1.generateBatchEmbeddings)(normNamesNeedingEmb)];
                    case 21:
                        normEmbMap = _6.sent();
                        for (_i = 0, reconciledItems_1 = reconciledItems; _i < reconciledItems_1.length; _i++) {
                            it = reconciledItems_1[_i];
                            stdName = (_l = (_k = it.normalized) === null || _k === void 0 ? void 0 : _k.standard_name) === null || _l === void 0 ? void 0 : _l.trim();
                            rawName = (_o = (_m = it.raw) === null || _m === void 0 ? void 0 : _m.name) === null || _o === void 0 ? void 0 : _o.trim();
                            if (stdName && stdName !== rawName) {
                                emb = normEmbMap.get(stdName);
                                if (emb && emb.length > 0) {
                                    it.normalized.name_embedding = emb;
                                }
                            }
                            else if (stdName && stdName === rawName && ((_q = (_p = it.raw) === null || _p === void 0 ? void 0 : _p.name_embedding) === null || _q === void 0 ? void 0 : _q.length)) {
                                it.normalized.name_embedding = it.raw.name_embedding;
                            }
                        }
                        _6.label = 22;
                    case 22:
                        mathTotals = deterministic_math_engine_1.DeterministicMathEngine.calculateTotals(reconciledItems.map(function (it) { return ({ total_net: it.raw.total_net, vat_rate: it.raw.vat_rate }); }));
                        docNumber = canonicalPayload.document.number || "WZ-".concat(Date.now());
                        cleanDocRef = docNumber.replace(/[^A-Za-z0-9]/g, '').substring(0, 15);
                        dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
                        uniqSeed = "".concat(vendorNip, "|").concat(docNumber, "|").concat(canonicalPayload.document.issue_date || '');
                        hashNum = 0;
                        for (i = 0; i < uniqSeed.length; i++) {
                            hashNum = (hashNum * 31 + uniqSeed.charCodeAt(i)) >>> 0;
                        }
                        shortHash = hashNum.toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
                        reconciliationId = "REC-".concat(dateStr, "-").concat(cleanDocRef || 'DOC', "-").concat(shortHash);
                        status = 'AUTO_RECONCILED';
                        requireDriverNote = (_r = policy.voice_rules.require_driver_note_for_auto_approve) !== null && _r !== void 0 ? _r : true;
                        lowValueThreshold = (_s = policy.voice_rules.auto_approve_without_driver_note_below_pln) !== null && _s !== void 0 ? _s : 300.0;
                        isUnderThreshold = mathTotals.totalNet <= lowValueThreshold;
                        hasAudioText = Boolean((driverAudioNote === null || driverAudioNote === void 0 ? void 0 : driverAudioNote.text) && driverAudioNote.text.trim().length > 0);
                        // KRYTYCZNA ZASADA: brak fizycznego potwierdzenia głosowego → sprawdź politykę
                        if (params.driverConfirmedPhoto) {
                            status = 'AUTO_RECONCILED';
                        }
                        else if (!driverAudit.is_physically_confirmed) {
                            if (!requireDriverNote) {
                                // Admin wyłączył wymóg notatki w ustawieniach → auto-zatwierdź
                                status = 'AUTO_RECONCILED';
                                driverAudit.verdict_reason = '✅ AUTO_RECONCILED: W ustawieniach wyłączono wymóg notatki głosowej kierowcy.';
                            }
                            else if (!hasAudioText && isUnderThreshold) {
                                // Brak nagrania, ale kwota ≤ próg auto-zatwierdzenia bez głosu
                                status = 'AUTO_RECONCILED';
                                driverAudit.verdict_reason = "\u2705 AUTO_RECONCILED (Polityka progowa): Kwota WZ (".concat(mathTotals.totalNet.toFixed(2), " z\u0142) mie\u015Bci si\u0119 w limicie ").concat(lowValueThreshold.toFixed(2), " z\u0142. Przyj\u0119to z automatu bez g\u0142osu kierowcy.");
                            }
                            else {
                                // Brak nagrania I kwota > próg → HITL wymagany
                                status = 'PENDING_HITL_VOICE';
                                driverAudit.verdict_reason = !hasAudioText
                                    ? "\u26A0\uFE0F PENDING_HITL_VOICE: Brak meldunku g\u0142osowego kierowcy. Warto\u015B\u0107 WZ (".concat(mathTotals.totalNet.toFixed(2), " z\u0142) przekracza limit auto-zatwierdzenia bez g\u0142osu (").concat(lowValueThreshold.toFixed(2), " z\u0142). Wymagane r\u0119czne potwierdzenie odbioru.")
                                    : "\u26A0\uFE0F PENDING_HITL_VOICE: Meldunek g\u0142osowy nie przeszed\u0142 weryfikacji (".concat(driverAudit.verdict_reason, "). Warto\u015B\u0107 WZ (").concat(mathTotals.totalNet.toFixed(2), " z\u0142). Wymagane zatwierdzenie.");
                            }
                        }
                        else if (requiresHitlLearning) {
                            status = 'PENDING_HITL_LEARNING';
                        }
                        financialSummary = {
                            total_net_wz: mathTotals.totalNet,
                            total_vat_wz: mathTotals.totalVat,
                            total_gross_wz: mathTotals.totalGross,
                            ksef_matched_invoice_no: null,
                            ksef_price_variance_pct: null,
                            budget_status: 'CHARGED_TO_SITE',
                        };
                        executionTimeMs = Math.round(performance.now() - startTime);
                        effectiveReconciliationId = reconciliationId;
                        mergedDriverAudit = driverAudit;
                        mergedParties = __assign(__assign({ vendor: {
                                nip: vendorNip,
                                name: vendorName,
                            }, buyer: {
                                nip: buyerNip,
                                name: buyerName,
                            }, target_site: targetSite, target_site_id: matchedSiteId, raw_site_hint: siteMatch.rawSiteHint || rawSiteHint || null, site_match_status: resolvedSiteStatus, site_candidates: resolvedCandidates }, (siteResolutionSource ? { site_resolution_source: siteResolutionSource } : {})), { site_match_confidence: siteMatchConfidence, site_match_method: siteMatchMethod });
                        mergedSourceFile = params.sourceFile;
                        mergedFinancialSummary = financialSummary;
                        mergedItems = reconciledItems;
                        mergedStatus = status;
                        if (!(persistToFirestore && canonicalPayload.document.number)) return [3 /*break*/, 30];
                        _6.label = 23;
                    case 23:
                        _6.trys.push([23, 29, , 30]);
                        normIncomingWz_1 = canonicalPayload.document.number.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        if (!normIncomingWz_1) return [3 /*break*/, 28];
                        existingDoc = void 0;
                        if (!vendorNip) return [3 /*break*/, 25];
                        return [4 /*yield*/, admin_1.adminDb
                                .collection('reconciled_deliveries')
                                .where('parties.vendor.nip', '==', vendorNip)
                                .limit(200)
                                .get()];
                    case 24:
                        existingSnap = _6.sent();
                        existingDoc = existingSnap.docs.find(function (d) {
                            var _a;
                            var data = d.data();
                            var normExisting = (((_a = data.metadata) === null || _a === void 0 ? void 0 : _a.source_wz_id) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                            return normExisting === normIncomingWz_1;
                        });
                        _6.label = 25;
                    case 25:
                        if (!!existingDoc) return [3 /*break*/, 27];
                        return [4 /*yield*/, admin_1.adminDb
                                .collection('reconciled_deliveries')
                                .orderBy('metadata.created_at', 'desc')
                                .limit(200)
                                .get()];
                    case 26:
                        recentSnap = _6.sent();
                        existingDoc = recentSnap.docs.find(function (d) {
                            var _a, _b, _c;
                            var data = d.data();
                            var normExisting = (((_a = data.metadata) === null || _a === void 0 ? void 0 : _a.source_wz_id) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                            if (normExisting !== normIncomingWz_1)
                                return false;
                            var existingNip = (((_c = (_b = data.parties) === null || _b === void 0 ? void 0 : _b.vendor) === null || _c === void 0 ? void 0 : _c.nip) || '').trim();
                            return !vendorNip || !existingNip || existingNip === vendorNip;
                        });
                        _6.label = 27;
                    case 27:
                        if (existingDoc) {
                            prev_1 = existingDoc.data();
                            effectiveReconciliationId = prev_1.reconciliation_id || existingDoc.id;
                            // Zachowaj 100% budowę i 100% potwierdzenie ze zdjęcia kierowcy, gdy później wchodzi cyfrowy PDF
                            if (((_t = prev_1.driver_audit) === null || _t === void 0 ? void 0 : _t.verification_method) === 'DRIVER_APP_PHOTO_CONFIRMED' && !params.driverConfirmedPhoto) {
                                mergedDriverAudit = prev_1.driver_audit;
                                mergedStatus = 'AUTO_RECONCILED';
                            }
                            if (((_u = prev_1.parties) === null || _u === void 0 ? void 0 : _u.site_match_method) === 'DRIVER_APP_SELECTED' && ((_v = prev_1.parties) === null || _v === void 0 ? void 0 : _v.target_site_id)) {
                                mergedParties = __assign(__assign({}, mergedParties), { target_site: prev_1.parties.target_site, target_site_id: prev_1.parties.target_site_id, site_match_status: 'MATCHED', site_candidates: prev_1.parties.site_candidates || [], site_resolution_source: prev_1.parties.site_resolution_source || 'MANUAL', site_match_confidence: 100, site_match_method: 'DRIVER_APP_SELECTED' });
                            }
                            if ((_w = prev_1.metadata) === null || _w === void 0 ? void 0 : _w.source_file) {
                                mergedSourceFile = prev_1.metadata.source_file;
                            }
                            if (((_x = prev_1.financial_summary) === null || _x === void 0 ? void 0 : _x.ksef_matched_invoice_no) || (((_z = (_y = prev_1.financial_summary) === null || _y === void 0 ? void 0 : _y.ksef_matched_invoice_nos) === null || _z === void 0 ? void 0 : _z.length) || 0) > 0) {
                                mergedFinancialSummary = __assign(__assign({}, financialSummary), { ksef_matched_invoice_no: prev_1.financial_summary.ksef_matched_invoice_no, ksef_matched_invoice_nos: prev_1.financial_summary.ksef_matched_invoice_nos, billing_status: prev_1.financial_summary.billing_status });
                            }
                            if (prev_1.items && prev_1.items.length === reconciledItems.length) {
                                mergedItems = reconciledItems.map(function (it, idx) {
                                    var _a, _b, _c;
                                    return (__assign(__assign({}, it), { billed_raw_qty: (_a = prev_1.items[idx]) === null || _a === void 0 ? void 0 : _a.billed_raw_qty, billed_norm_qty: (_b = prev_1.items[idx]) === null || _b === void 0 ? void 0 : _b.billed_norm_qty, invoice_allocations: (_c = prev_1.items[idx]) === null || _c === void 0 ? void 0 : _c.invoice_allocations }));
                                });
                            }
                        }
                        _6.label = 28;
                    case 28: return [3 /*break*/, 30];
                    case 29:
                        dupErr_1 = _6.sent();
                        console.warn('[Module2Orchestrator] WZ dedup lookup warning:', dupErr_1);
                        return [3 /*break*/, 30];
                    case 30:
                        result = {
                            reconciliation_id: effectiveReconciliationId,
                            metadata: __assign({ created_at: new Date().toISOString(), status: mergedStatus, confidence_score: mergedStatus === 'AUTO_RECONCILED' ? 1.0 : 0.85, source_wz_id: ((_0 = canonicalPayload.document) === null || _0 === void 0 ? void 0 : _0.number) || ((_1 = canonicalPayload.meta) === null || _1 === void 0 ? void 0 : _1.ingest_id) || "ING-".concat(cleanDocRef), ingest_id: (_2 = canonicalPayload.meta) === null || _2 === void 0 ? void 0 : _2.ingest_id, source_type: canonicalPayload.meta.source_type, document_category: ((_3 = canonicalPayload.document) === null || _3 === void 0 ? void 0 : _3.invoice_category) || 'MATERIAL_PURCHASE', document_date: ((_4 = canonicalPayload.document) === null || _4 === void 0 ? void 0 : _4.issue_date) || null, processing_time_ms: executionTimeMs }, (mergedSourceFile ? { source_file: mergedSourceFile } : {})),
                            parties: mergedParties,
                            manager_signature: {
                                is_signed: false,
                            },
                            driver_audit: mergedDriverAudit,
                            items: mergedItems,
                            financial_summary: mergedFinancialSummary,
                        };
                        if (!persistToFirestore) return [3 /*break*/, 35];
                        _6.label = 31;
                    case 31:
                        _6.trys.push([31, 33, , 35]);
                        return [4 /*yield*/, admin_1.adminDb.collection('reconciled_deliveries').doc(effectiveReconciliationId).set(result, { merge: true })];
                    case 32:
                        _6.sent();
                        return [3 /*break*/, 35];
                    case 33:
                        err_2 = _6.sent();
                        console.warn('[Module2Orchestrator] Firestore delivery persistence warning:', err_2);
                        return [4 /*yield*/, biuro_logger_1.BiuroLogger.log({
                                run_id: ((_5 = canonicalPayload.meta) === null || _5 === void 0 ? void 0 : _5.ingest_id) || effectiveReconciliationId,
                                file_name: docNumber,
                                step: 'FIRESTORE_SAVE',
                                level: 'ERROR',
                                message: "B\u0142\u0105d zapisu WZ (".concat(effectiveReconciliationId, ") do Firestore: ").concat((err_2 === null || err_2 === void 0 ? void 0 : err_2.message) || String(err_2)),
                            })];
                    case 34:
                        _6.sent();
                        return [3 /*break*/, 35];
                    case 35: return [2 /*return*/, result];
                }
            });
        });
    };
    return Module2Orchestrator;
}());
exports.Module2Orchestrator = Module2Orchestrator;
