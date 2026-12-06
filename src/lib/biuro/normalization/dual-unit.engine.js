"use strict";
// src/lib/biuro/normalization/dual-unit.engine.ts
//
// Podagent Reprezentacji Dwutorowej (Dual-Unit State Engine)
// Tworzy nienaruszalny stan dwutorowy:
// Tor 1 (RAW) - nienaruszony obraz dokumentu źródłowego z papieru WZ
// Tor 2 (NORMALIZED) - ujednolicony format kosztorysowy PESAM (m2, mb, szt, kg)
// Zgodny ze specyfikacją biuro-ai.md §Część 2/3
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DualUnitEngine = void 0;
var deterministic_math_engine_1 = require("./deterministic-math.engine");
var DualUnitEngine = /** @class */ (function () {
    function DualUnitEngine() {
    }
    /**
     * Generuje dwutorowy rekord pozycji z zachowaniem żelaznej reguły niezmienności sumy netto
     */
    DualUnitEngine.processItem = function (params) {
        var raw = params.raw, vendorRule = params.vendorRule, discoveredGeometry = params.discoveredGeometry;
        var rawUnitPrice = raw.unit_price_net || (raw.total_net && raw.quantity > 0 ? deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(raw.total_net / raw.quantity) : 0);
        var rawTotalNet = raw.total_net || deterministic_math_engine_1.DeterministicMathEngine.roundCurrency(raw.quantity * rawUnitPrice);
        // ── Tor 1: Dane Surowe z Papieru (RAW) ──
        var torRaw = __assign(__assign(__assign({ name: raw.raw_name }, (raw.ocr_raw_name && raw.ocr_raw_name !== raw.raw_name
            ? { ocr_raw_name: raw.ocr_raw_name }
            : {})), (Array.isArray(raw.name_embedding) && raw.name_embedding.length > 0
            ? { name_embedding: raw.name_embedding }
            : {})), { quantity: raw.quantity, unit: raw.raw_unit || 'szt', unit_price_net: rawUnitPrice, total_net: rawTotalNet, vat_rate: raw.vat_rate !== null && raw.vat_rate !== undefined ? raw.vat_rate : 23 });
        // ── Dobór reguły konwersji (Pamięć dostawcy -> Odkrycie geometrii -> 1:1) ──
        var multiplier = 1.0;
        var formula = '1:1';
        var source = 'DEFAULT_1TO1';
        var canonicalId = 'MAT-UNKNOWN';
        var canonicalName = raw.raw_name;
        var accountingUnit = (raw.raw_unit === 'm2' || raw.raw_unit === 'mb' || raw.raw_unit === 'kg') ? raw.raw_unit : 'szt';
        var confidence = 0.5;
        var requiresHitl = false;
        var hitlNote;
        if (vendorRule) {
            multiplier = vendorRule.conversion_rule.multiplier;
            formula = vendorRule.conversion_rule.formula;
            source = 'VENDOR_PROFILE_CACHE';
            canonicalId = vendorRule.canonical_product_id;
            canonicalName = vendorRule.canonical_name;
            accountingUnit = vendorRule.pesam_accounting_unit;
            confidence = vendorRule.confidence_score;
        }
        else if (discoveredGeometry) {
            multiplier = discoveredGeometry.conversion_rule.multiplier;
            formula = discoveredGeometry.conversion_rule.formula;
            source = 'AUTO_GEOMETRY_DISCOVERY';
            canonicalId = discoveredGeometry.canonical_product_id;
            canonicalName = discoveredGeometry.canonical_name;
            accountingUnit = discoveredGeometry.pesam_accounting_unit;
            confidence = discoveredGeometry.confidence_score;
            if (!discoveredGeometry.is_high_confidence) {
                requiresHitl = true;
                hitlNote = discoveredGeometry.hitl_reason || 'Niska pewność przelicznika geometrii';
            }
        }
        // ── Deterministyczne Przeliczenie Matematyczne ──
        var mathResult = deterministic_math_engine_1.DeterministicMathEngine.convertDualUnit({
            rawQuantity: torRaw.quantity,
            rawUnitPriceNet: torRaw.unit_price_net,
            multiplier: multiplier,
            operation: 'MULTIPLY',
        });
        // ── Tor 2: Dane Znormalizowane PESAM (NORMALIZED) ──
        var torNormalized = {
            standard_name: canonicalName,
            quantity: mathResult.normalizedQuantity,
            unit: accountingUnit,
            unit_price_net: mathResult.normalizedUnitPriceNet,
            total_net: mathResult.normalizedTotalNet,
        };
        var conversion = {
            multiplier: multiplier,
            formula: formula,
            source: source,
            confidence: confidence,
        };
        return {
            lp: raw.lp,
            canonical_id: canonicalId,
            raw: torRaw,
            normalized: torNormalized,
            conversion: conversion,
            requires_hitl_approval: requiresHitl,
            hitl_note: hitlNote,
        };
    };
    return DualUnitEngine;
}());
exports.DualUnitEngine = DualUnitEngine;
