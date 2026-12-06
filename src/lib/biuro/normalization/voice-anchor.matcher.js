"use strict";
// src/lib/biuro/normalization/voice-anchor.matcher.ts
//
// Podagent Weryfikacji Kotwicy (Checksum & Anchor Matcher)
// Implementuje procedurę meldunku SOP z pełną konfigurowalnością tolerancji:
// - Tolerancja różnicy liczby wierszy (np. +/- 0, 1, 2, 3 pozycje)
// - Obsługa braku deklaracji liczby pozycji
// - Tolerancja ilościowa towaru kotwiczącego (+/- X%)
// - Próg drobnicy montażowej
Object.defineProperty(exports, "__esModule", { value: true });
exports.VoiceAnchorMatcher = void 0;
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var deterministic_math_engine_1 = require("./deterministic-math.engine");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var VoiceAnchorMatcher = /** @class */ (function () {
    function VoiceAnchorMatcher() {
    }
    /**
     * Parsowanie tekstu meldunku kierowcy na ustrukturyzowane pola
     */
    VoiceAnchorMatcher.parseDeclaration = function (text) {
        var raw = text.trim();
        var result = {};
        // 1. Wykrycie liczby pozycji: np. "7 pozycji", "siedem pozycji", "7 wierszy", "7 pozycji na kwicie"
        var lineCountMatch = raw.match(/(\d+)\s*(?:pozycji|pozycje|pozycja|wierszy|wiersze|wiersz|sztuk pozycji)/i);
        if (lineCountMatch) {
            result.declaredLineCount = parseInt(lineCountMatch[1], 10);
        }
        else {
            var wordMap = {
                'jedna': 1, 'jeden': 1, 'dwa': 2, 'dwie': 2, 'trzy': 3, 'cztery': 4,
                'pięć': 5, 'piec': 5, 'sześć': 6, 'szesc': 6, 'siedem': 7, 'osiem': 8,
                'dziewięć': 9, 'dziewiec': 9, 'dziesięć': 10, 'dziesiec': 10
            };
            for (var _i = 0, _a = Object.entries(wordMap); _i < _a.length; _i++) {
                var _b = _a[_i], word = _b[0], val = _b[1];
                if (new RegExp("\\b".concat(word, "\\s+pozycji"), 'i').test(raw)) {
                    result.declaredLineCount = val;
                    break;
                }
            }
        }
        // 2. Wykrycie towaru kotwiczącego: np. "w tym 6 płyt OSB", "6 płyt osb", "w tym 27 profili"
        // Usuwamy frazę z liczbą pozycji (np. "2 pozycje"), aby nie została mylnie uznana za towar kotwiczący
        var rawForAnchor = raw.replace(/\b\d+\s*(?:pozycji|pozycje|pozycja|wierszy|wiersze|wiersz|sztuk pozycji)\b[,.\s]*/gi, ' ');
        var anchorMatch = rawForAnchor.match(/(?:w tym|w tym jest|oraz|głównie|glownie)\s*(\d+(?:[.,]\d+)?)\s*(?:szt\.?|sztuk|płyt|plyt|opakowań|opak|paczek|metrów|mb|rolek)?\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,35})/i)
            || rawForAnchor.match(/(\d+(?:[.,]\d+)?)\s*(?:szt\.?|sztuk|płyt|plyt|opakowań|opak|paczek|metrów|mb|rolek)?\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,35})/i);
        if (anchorMatch) {
            var qtyStr = anchorMatch[1].replace(',', '.');
            result.anchorItemQuantity = parseFloat(qtyStr);
            result.anchorItemName = anchorMatch[2].trim().replace(/\s+(na|dla|budowa|kielce|debica).*$/i, '');
        }
        else {
            var nameOnlyMatch = rawForAnchor.match(/(?:w tym|w tym jest|oraz|głównie|glownie)\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,40})/i);
            if (nameOnlyMatch) {
                result.anchorItemName = nameOnlyMatch[1].trim().replace(/\s+(na|dla|budowa|kielce|debica).*$/i, '');
            }
        }
        // 3. Wykrycie budowy: np. "na Kielce", "dla Kielce Przychodnia", "na TC H400"
        var siteMatch = raw.match(/(?:na\s+budow[ęeia]|na|do|budow[aęe]|plac)\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]+?)(?:,|\.|\b\d|\bw tym|$)/i);
        if (siteMatch) {
            result.siteHint = siteMatch[1].trim();
        }
        // 4. Wykrycie dostawcy: np. "CMB", "CMB Dębica", "SIG", "Castorama", "Ogrodnik"
        var vendorMatch = raw.match(/\b(CMB(?:\s+D[ęe]bica)?|SIG|Castorama|Leroy|Bricoman|Brico|MFO|Ogrodnik(?:\s+Ruciak)?)\b/i);
        if (vendorMatch) {
            result.vendorHint = vendorMatch[1].trim();
        }
        return result;
    };
    /**
     * Główna procedura weryfikacji sumy kontrolnej i kotwicy z uwzględnieniem konfigurowalnych tolerancji
     */
    VoiceAnchorMatcher.verify = function (input) {
        var _a, _b, _c;
        var driverText = input.driverText, driverAudioRef = input.driverAudioRef, driverName = input.driverName, wzItems = input.wzItems, wzVendorName = input.wzVendorName, wzTargetSite = input.wzTargetSite, wzSiteMatchStatus = input.wzSiteMatchStatus, wzSiteCandidates = input.wzSiteCandidates, anchorItems = input.anchorItems, _d = input.matchedByExactWzRef, matchedByExactWzRef = _d === void 0 ? false : _d, _e = input.policy, policy = _e === void 0 ? matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY : _e;
        if (!driverText || driverText.trim().length === 0) {
            return {
                verification_method: 'NONE',
                is_physically_confirmed: false,
                verdict_reason: 'Brak meldunku głosowego kierowcy w systemie.',
                driver_name: driverName,
            };
        }
        var parsed = this.parseDeclaration(driverText);
        var actualLineCount = wzItems.length;
        var declaredLineCount = parsed.declaredLineCount;
        // ── KROK 0: Zgodność Kontekstu (Dostawca / Budowa) ──
        var contextMatched = true;
        var contextMismatchReason = '';
        if (parsed.vendorHint && wzVendorName) {
            var vendorHintUpper = parsed.vendorHint.toUpperCase();
            var wzVendorUpper = wzVendorName.toUpperCase();
            if (!wzVendorUpper.includes(vendorHintUpper)) {
                contextMatched = false;
                contextMismatchReason += "Niezgodno\u015B\u0107 dostawcy: meldunek \"".concat(parsed.vendorHint, "\" vs WZ \"").concat(wzVendorName, "\". ");
            }
        }
        if (parsed.siteHint && wzTargetSite) {
            var siteHintCan = (0, site_matcher_1.canonicalizeSiteText)(parsed.siteHint);
            var wzSiteCan = (0, site_matcher_1.canonicalizeSiteText)(wzTargetSite);
            var directSubMatch = wzSiteCan.includes(siteHintCan) || siteHintCan.includes(wzSiteCan);
            var hintTokens = (0, site_matcher_1.tokenizeSiteText)(parsed.siteHint);
            var wzTokens_1 = (0, site_matcher_1.tokenizeSiteText)(wzTargetSite);
            var allHintTokensInWz = hintTokens.length > 0 &&
                hintTokens.every(function (ht) { return wzTokens_1.includes(ht) || wzTokens_1.some(function (wt) { return wt.includes(ht); }); });
            var candidateOrAmbiguousMatch = false;
            if (!directSubMatch &&
                !allHintTokensInWz &&
                (wzSiteMatchStatus === 'AMBIGUOUS' || wzSiteMatchStatus === 'UNMATCHED')) {
                if (wzSiteCandidates && wzSiteCandidates.length > 0) {
                    var candMatch = (0, site_matcher_1.matchSiteFromHint)(parsed.siteHint, wzSiteCandidates);
                    if (candMatch.status === 'MATCHED' || candMatch.candidates.length > 0) {
                        candidateOrAmbiguousMatch = true;
                    }
                }
                if (!candidateOrAmbiguousMatch && hintTokens.some(function (ht) { return wzTokens_1.includes(ht); })) {
                    candidateOrAmbiguousMatch = true;
                }
            }
            if (!directSubMatch && !allHintTokensInWz && !candidateOrAmbiguousMatch) {
                contextMatched = false;
                contextMismatchReason += "Niezgodno\u015B\u0107 budowy: meldunek \"".concat(parsed.siteHint, "\" vs WZ \"").concat(wzTargetSite, "\". ");
            }
        }
        if (!contextMatched) {
            return {
                verification_method: 'CHECKSUM_AND_ANCHOR',
                is_physically_confirmed: false,
                declared_line_count: declaredLineCount,
                actual_line_count: actualLineCount,
                line_count_matched: false,
                driver_audio_ref: driverAudioRef,
                driver_audio_text: driverText,
                verdict_reason: "\u274C Odrzucono powi\u0105zanie: ".concat(contextMismatchReason),
                driver_name: driverName,
            };
        }
        // ── KROK 1: Suma Kontrolna Wierszy z Konfigurowalną Tolerancją ──
        var maxDiscrepancy = (_a = policy.voice_rules.max_row_count_discrepancy) !== null && _a !== void 0 ? _a : 1;
        var allowMissingCount = (_b = policy.voice_rules.allow_missing_row_count_declaration) !== null && _b !== void 0 ? _b : true;
        var lineCountMatched = true;
        var lineCountDifference = 0;
        if (declaredLineCount !== undefined) {
            lineCountDifference = Math.abs(actualLineCount - declaredLineCount);
            lineCountMatched = lineCountDifference <= maxDiscrepancy;
        }
        else {
            // Kierowca nie podał liczby wierszy
            lineCountMatched = allowMissingCount;
        }
        var lineCountWarning = null;
        if (declaredLineCount !== undefined && !lineCountMatched) {
            lineCountWarning = "\u26A0\uFE0F UWAGA HITL: Przekroczono tolerancj\u0119 wierszy (kierowca: ".concat(declaredLineCount, ", WZ: ").concat(actualLineCount, ", r\u00F3\u017Cnica: ").concat(lineCountDifference, ", maks: ").concat(maxDiscrepancy, ").");
        }
        // ── KROK 2: Test Towaru Kotwiczącego z Tolerancją Ilościową ──
        var anchorTolerancePct = (_c = policy.voice_rules.anchor_quantity_tolerance_pct) !== null && _c !== void 0 ? _c : 5.0;
        var anchorMatched = false;
        var anchorItemFoundName;
        var firstStructuredAnchor = Array.isArray(anchorItems) && anchorItems.length > 0 ? anchorItems[0] : undefined;
        var effectiveAnchorName = (firstStructuredAnchor === null || firstStructuredAnchor === void 0 ? void 0 : firstStructuredAnchor.name) || parsed.anchorItemName;
        var effectiveAnchorQty = firstStructuredAnchor !== undefined
            ? (typeof firstStructuredAnchor.quantity === 'number' && Number.isFinite(firstStructuredAnchor.quantity)
                ? firstStructuredAnchor.quantity
                : undefined)
            : parsed.anchorItemQuantity;
        var matchAnchorStem = function (wzItemName, anchorName) {
            var norm = function (s) {
                return s
                    .toUpperCase()
                    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, function (ch) { return ({ 'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N', 'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z' }[ch] || ch); })
                    .replace(/[^A-Z0-9]+/g, ' ')
                    .trim()
                    .split(/\s+/)
                    .filter(function (t) { return t.length >= 3; });
            };
            var wzTokens = norm(wzItemName);
            var aTokens = norm(anchorName);
            if (wzTokens.length === 0 || aTokens.length === 0)
                return false;
            var lev1 = function (a, b) {
                if (Math.abs(a.length - b.length) > 1)
                    return false;
                var m = a.length;
                var n = b.length;
                var dp = Array.from({ length: n + 1 }, function (_, j) { return j; });
                for (var i = 1; i <= m; i++) {
                    var prev = dp[0];
                    dp[0] = i;
                    for (var j = 1; j <= n; j++) {
                        var temp = dp[j];
                        dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
                        prev = temp;
                    }
                }
                return dp[n] <= 1;
            };
            return aTokens.some(function (at) {
                return wzTokens.some(function (wt) {
                    if (wt === at || wt.includes(at) || at.includes(wt))
                        return true;
                    var minLen = Math.min(wt.length, at.length);
                    if (minLen >= 4 && wt.slice(0, 4) === at.slice(0, 4))
                        return true;
                    return minLen >= 5 && lev1(wt, at);
                });
            });
        };
        if (effectiveAnchorName) {
            for (var _i = 0, wzItems_1 = wzItems; _i < wzItems_1.length; _i++) {
                var item = wzItems_1[_i];
                if (matchAnchorStem(item.name, effectiveAnchorName)) {
                    anchorItemFoundName = item.name;
                    if (effectiveAnchorQty === undefined) {
                        // Kierowca podał tylko nazwę przykładowego towaru bez ilości — nie odrzucamy przez verifyQuantityMatch!
                        anchorMatched = true;
                        break;
                    }
                    var isQtyMatch = deterministic_math_engine_1.DeterministicMathEngine.verifyQuantityMatch(effectiveAnchorQty, item.quantity, anchorTolerancePct);
                    if (isQtyMatch) {
                        anchorMatched = true;
                        break;
                    }
                }
            }
            if (policy.voice_rules.require_anchor_match && !anchorMatched && !matchedByExactWzRef) {
                return {
                    verification_method: 'CHECKSUM_AND_ANCHOR',
                    is_physically_confirmed: false,
                    declared_line_count: declaredLineCount,
                    actual_line_count: actualLineCount,
                    line_count_matched: lineCountMatched,
                    anchor_item: effectiveAnchorName,
                    anchor_quantity_matched: false,
                    driver_audio_ref: driverAudioRef,
                    driver_audio_text: driverText,
                    verdict_reason: "\u26A0\uFE0F ALERT HITL: Rozbie\u017Cno\u015B\u0107 Towaru Kotwicz\u0105cego. Kierowca zg\u0142osi\u0142: \"".concat(effectiveAnchorQty !== undefined ? "".concat(effectiveAnchorQty, "x ") : '').concat(effectiveAnchorName, "\", na kwicie WZ brak zgodnej pozycji."),
                    driver_name: driverName,
                };
            }
        }
        else {
            anchorMatched = true;
        }
        // ── KROK 3: Sukces z Raportem Zastosowanych Reguł Tolerancji ──
        var summaryNotes = [];
        if (declaredLineCount !== undefined) {
            if (declaredLineCount === actualLineCount) {
                summaryNotes.push("Suma wierszy zgodna co do sztuki (".concat(actualLineCount, ")"));
            }
            else if (lineCountMatched) {
                summaryNotes.push("R\u00F3\u017Cnica ".concat(lineCountDifference, " wierszy mie\u015Bci si\u0119 w tolerancji \u00B1").concat(maxDiscrepancy));
            }
            else if (lineCountWarning) {
                summaryNotes.push(lineCountWarning);
            }
        }
        else if (allowMissingCount) {
            summaryNotes.push('Pominięto brak liczby wierszy (zgodnie z polityką)');
        }
        if (effectiveAnchorName) {
            summaryNotes.push("Kotwica: ".concat(effectiveAnchorQty !== undefined ? "".concat(effectiveAnchorQty, " ") : '').concat(effectiveAnchorName, " potwierdzona"));
        }
        return {
            verification_method: 'CHECKSUM_AND_ANCHOR',
            is_physically_confirmed: true,
            declared_line_count: declaredLineCount,
            actual_line_count: actualLineCount,
            line_count_matched: lineCountMatched,
            anchor_item: anchorItemFoundName || effectiveAnchorName,
            anchor_quantity_matched: effectiveAnchorQty !== undefined ? anchorMatched : true,
            driver_audio_ref: driverAudioRef,
            driver_audio_text: driverText,
            verdict_reason: lineCountWarning
                ? "\u2705 AUTO_VERIFIED (z uwag\u0105): ".concat(summaryNotes.join(' • '))
                : "\u2705 AUTO_VERIFIED: Przyj\u0119cie towaru potwierdzone g\u0142osem (".concat(summaryNotes.join(', '), ")."),
            driver_name: driverName,
        };
    };
    return VoiceAnchorMatcher;
}());
exports.VoiceAnchorMatcher = VoiceAnchorMatcher;
