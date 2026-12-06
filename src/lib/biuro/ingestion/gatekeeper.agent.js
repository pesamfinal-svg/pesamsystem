"use strict";
// src/lib/biuro/ingestion/gatekeeper.agent.ts
//
// Agent Walidacji Syntaktycznej (Gatekeeper)
// Bada poprawność danych wygenerowanych przez agentów roboczych.
// Sprawdza matematyczną zgodność sum oraz decyduje, czy konieczny jest
// A2A Handshake (przekazanie zlecenia do fallbacku Vision).
Object.defineProperty(exports, "__esModule", { value: true });
exports.GatekeeperAgent = void 0;
var GatekeeperAgent = /** @class */ (function () {
    function GatekeeperAgent() {
    }
    /**
     * Waliduje zunifikowany payload pod kątem spójności matematycznej i kompletności.
     */
    GatekeeperAgent.validate = function (payload) {
        var _a;
        // 1. Sprawdzenie obecności pozycji
        if (!payload.items || payload.items.length === 0) {
            return {
                isValid: false,
                requiresFallback: true,
                reason: 'Dokument nie zawiera żadnych odczytanych pozycji.'
            };
        }
        // 2. W przypadku KSeF i Audio walidacja kwotowa ma inny charakter
        if (payload.meta.source_type === 'KSEF_XML' || payload.meta.source_type === 'KSEF_JSON') {
            return { isValid: true, requiresFallback: false, reason: 'Walidacja KSeF: dane pochodzą z zaufanego strumienia cyfrowego.' };
        }
        if (payload.meta.source_type === 'DRIVER_AUDIO') {
            return { isValid: true, requiresFallback: false, reason: 'Walidacja Audio: deklaracja słowna kierowcy (ilościowa).' };
        }
        // 3. Walidacja matematyczna: suma pozycji netto vs suma w nagłówku
        var declaredNet = (_a = payload.totals) === null || _a === void 0 ? void 0 : _a.total_net;
        var items = payload.items;
        // Jeśli brak zadeklarowanej sumy lub pozycje nie mają cen (np. prosta WZ ilościowa bez cen) -> akceptujemy
        var hasItemPrices = items.some(function (it) { return it.total_net !== null && it.total_net !== undefined && it.total_net > 0; });
        if (!declaredNet || !hasItemPrices) {
            return { isValid: true, requiresFallback: false, reason: 'WZ ilościowa (brak cen jednostkowych netto w nagłówku).' };
        }
        var calculatedNet = Math.round(items.reduce(function (sum, it) { return sum + (it.total_net || 0); }, 0) * 100) / 100;
        var difference = Math.round(Math.abs(calculatedNet - declaredNet) * 100) / 100;
        var discrepancyPct = declaredNet > 0 ? (difference / declaredNet) * 100 : 0;
        var isExactMatch = difference === 0;
        // Podgląd wzoru matematycznego: np. "266.49 + 98.84 + ... = 790.58 zł"
        var formulaParts = items.slice(0, 5).map(function (it) { return (it.total_net || 0).toFixed(2); });
        var formulaSuffix = items.length > 5 ? " + ... (".concat(items.length - 5, " poz.)") : '';
        var formulaPreview = "".concat(formulaParts.join(' + ')).concat(formulaSuffix, " = ").concat(calculatedNet.toFixed(2), " z\u0142");
        var mathModel = {
            calculatedNet: calculatedNet,
            declaredNet: declaredNet,
            difference: difference,
            discrepancyPct: Math.round(discrepancyPct * 10) / 10,
            isExactMatch: isExactMatch,
            formulaPreview: formulaPreview
        };
        // Tolerancja do 1.5% na zaokrąglenia groszowe
        if (discrepancyPct > 1.5) {
            return {
                isValid: false,
                requiresFallback: true,
                mathDiscrepancyPct: Math.round(discrepancyPct * 10) / 10,
                mathModel: mathModel,
                reason: "Niezgodno\u015B\u0107 matematyczna: suma pozycji (".concat(calculatedNet.toFixed(2), " z\u0142) r\u00F3\u017Cni si\u0119 o ").concat(discrepancyPct.toFixed(1), "% od sumy nag\u0142\u00F3wka (").concat(declaredNet.toFixed(2), " z\u0142).")
            };
        }
        return {
            isValid: true,
            requiresFallback: false,
            mathModel: mathModel,
            reason: isExactMatch
                ? "100% zgodno\u015Bci matematycznej: suma pozycji (".concat(calculatedNet.toFixed(2), " z\u0142) idealnie pokrywa si\u0119 z nag\u0142\u00F3wkiem.")
                : "Zgodno\u015B\u0107 w granicach tolerancji groszowej (r\u00F3\u017Cnica ".concat(difference.toFixed(2), " z\u0142).")
        };
    };
    return GatekeeperAgent;
}());
exports.GatekeeperAgent = GatekeeperAgent;
