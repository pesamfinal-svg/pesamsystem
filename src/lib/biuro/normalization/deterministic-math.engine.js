"use strict";
// src/lib/biuro/normalization/deterministic-math.engine.ts
//
// Agent Matematyk (Deterministyczny Kalkulator TS)
// Żelazna Reguła: Modelowi AI NIE WOLNO wykonać ani jednego działania arytmetycznego!
// Wszystkie sumy, zaokrąglenia groszowe i przeliczniki są liczone tutaj.
// Zgodny ze specyfikacją biuro-ai.md §Część 1/3
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeterministicMathEngine = void 0;
var DeterministicMathEngine = /** @class */ (function () {
    function DeterministicMathEngine() {
    }
    /**
     * Bezpieczne zaokrąglenie walutowe do 2 miejsc po przecinku (do grosza).
     */
    DeterministicMathEngine.roundCurrency = function (amount) {
        return Math.round((amount + Number.EPSILON) * 100) / 100;
    };
    /**
     * Zaokrąglenie jednostkowe/metryczne do 4 miejsc po przecinku.
     */
    DeterministicMathEngine.roundUnits = function (quantity) {
        return Math.round((quantity + Number.EPSILON) * 10000) / 10000;
    };
    /**
     * Zaokrąglenie wskaźników procentowych do 2 miejsc po przecinku.
     */
    DeterministicMathEngine.roundPct = function (pct) {
        return Math.round((pct + Number.EPSILON) * 100) / 100;
    };
    /**
     * Przeliczenie ilości i ceny jednostkowej przy danym mnożniku:
     * raw_quantity * multiplier = normalized_quantity
     * total_net pozostaje nienaruszone (identyczne do grosza).
     * normalized_unit_price = total_net / normalized_quantity
     */
    DeterministicMathEngine.convertDualUnit = function (params) {
        var rawQuantity = params.rawQuantity, rawUnitPriceNet = params.rawUnitPriceNet, multiplier = params.multiplier, _a = params.operation, operation = _a === void 0 ? 'MULTIPLY' : _a;
        var rawTotalNet = this.roundCurrency(rawQuantity * rawUnitPriceNet);
        var normalizedQuantity = rawQuantity;
        if (operation === 'MULTIPLY') {
            normalizedQuantity = this.roundUnits(rawQuantity * multiplier);
        }
        else if (operation === 'DIVIDE' && multiplier > 0) {
            normalizedQuantity = this.roundUnits(rawQuantity / multiplier);
        }
        // Aby zachować dokładność finansową, kwota łączna pozycji jest twardo równa rawTotalNet
        var normalizedTotalNet = rawTotalNet;
        var normalizedUnitPriceNet = normalizedQuantity > 0
            ? this.roundCurrency(normalizedTotalNet / normalizedQuantity)
            : 0;
        return {
            rawTotalNet: rawTotalNet,
            normalizedQuantity: normalizedQuantity,
            normalizedUnitPriceNet: normalizedUnitPriceNet,
            normalizedTotalNet: normalizedTotalNet,
        };
    };
    /**
     * Obliczenie odchyłki ceny (Variance) w ujęciu procentowym i kwotowym:
     * Variance % = ((Cena_KSeF - Cena_WZ) / Cena_WZ) * 100
     */
    DeterministicMathEngine.calculatePriceVariance = function (params) {
        var priceWz = params.priceWz, priceKsef = params.priceKsef;
        var varianceAmount = this.roundCurrency(priceKsef - priceWz);
        if (priceWz <= 0) {
            return {
                variancePct: 0,
                varianceAmount: varianceAmount,
                isPriceIncrease: varianceAmount > 0,
                isPriceDecrease: varianceAmount < 0,
                isIdentical: varianceAmount === 0,
            };
        }
        var variancePct = this.roundPct(((priceKsef - priceWz) / priceWz) * 100);
        return {
            variancePct: variancePct,
            varianceAmount: varianceAmount,
            isPriceIncrease: variancePct > 0.05,
            isPriceDecrease: variancePct < -0.05,
            isIdentical: Math.abs(variancePct) <= 0.05,
        };
    };
    /**
     * Weryfikacja sumy kontrolnej wierszy (Checksum)
     */
    DeterministicMathEngine.verifyRowChecksum = function (declaredCount, actualCount) {
        var matches = declaredCount === actualCount;
        var difference = actualCount - declaredCount;
        return {
            matches: matches,
            difference: difference,
            summary: matches
                ? "Suma kontrolna wierszy poprawna (".concat(declaredCount, " == ").concat(actualCount, ").")
                : "Rozbie\u017Cno\u015B\u0107 sumy kontrolnej: deklarowano ".concat(declaredCount, ", na dokumencie jest ").concat(actualCount, " wierszy (r\u00F3\u017Cnica: ").concat(difference, ")."),
        };
    };
    /**
     * Weryfikacja tolerancji ilościowej (np. ±2% lub ±1 sztuka przy małych liczbach)
     */
    DeterministicMathEngine.verifyQuantityMatch = function (declaredQty, actualQty, tolerancePct) {
        if (tolerancePct === void 0) { tolerancePct = 2.0; }
        if (declaredQty === actualQty)
            return true;
        if (declaredQty <= 0)
            return false;
        var diff = Math.abs(declaredQty - actualQty);
        var diffPct = (diff / declaredQty) * 100;
        return diffPct <= tolerancePct;
    };
    /**
     * Obliczenie sum dokumentu z zaokrągleniem bankowym.
     */
    DeterministicMathEngine.calculateTotals = function (items) {
        var totalNet = 0;
        var totalVat = 0;
        for (var _i = 0, items_1 = items; _i < items_1.length; _i++) {
            var item = items_1[_i];
            var net = this.roundCurrency(item.total_net || 0);
            var vatRate = item.vat_rate !== undefined ? item.vat_rate : 23;
            var vat = this.roundCurrency((net * vatRate) / 100);
            totalNet = this.roundCurrency(totalNet + net);
            totalVat = this.roundCurrency(totalVat + vat);
        }
        var totalGross = this.roundCurrency(totalNet + totalVat);
        return { totalNet: totalNet, totalVat: totalVat, totalGross: totalGross };
    };
    return DeterministicMathEngine;
}());
exports.DeterministicMathEngine = DeterministicMathEngine;
