// src/lib/biuro/normalization/voice-anchor.matcher.ts
//
// Podagent Weryfikacji Kotwicy (Checksum & Anchor Matcher)
// Implementuje procedurę meldunku SOP z pełną konfigurowalnością tolerancji:
// - Tolerancja różnicy liczby wierszy (np. +/- 0, 1, 2, 3 pozycje)
// - Obsługa braku deklaracji liczby pozycji
// - Tolerancja ilościowa towaru kotwiczącego (+/- X%)
// - Próg drobnicy montażowej

import { DriverAuditInfo } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { DeterministicMathEngine } from './deterministic-math.engine';
import {
  canonicalizeSiteText,
  matchSiteFromHint,
  tokenizeSiteText,
  type SiteCandidate,
  type SiteMatchStatus,
} from '@/lib/biuro/site-matcher';

export interface VoiceAnchorInput {
  driverText: string;
  driverAudioRef?: string;
  driverName?: string;
  wzItems: Array<{
    lp: number;
    name: string;
    quantity: number;
    unit?: string;
    total_net?: number | null;
  }>;
  wzVendorName?: string;
  wzVendorNip?: string;
  wzTargetSite?: string;
  wzSiteMatchStatus?: SiteMatchStatus;
  wzSiteCandidates?: SiteCandidate[];
  anchorItems?: Array<{ name: string; quantity?: number | null; unit?: string | null }>;
  matchedByExactWzRef?: boolean;
  policy?: BiuroMatchingPolicy;
}

export interface VoiceParsedDeclaration {
  vendorHint?: string;
  siteHint?: string;
  declaredLineCount?: number;
  anchorItemName?: string;
  anchorItemQuantity?: number;
  anchorItemUnit?: string;
}

export class VoiceAnchorMatcher {
  /**
   * Parsowanie tekstu meldunku kierowcy na ustrukturyzowane pola
   */
  static parseDeclaration(text: string): VoiceParsedDeclaration {
    const raw = text.trim();
    const result: VoiceParsedDeclaration = {};

    // 1. Wykrycie liczby pozycji: np. "7 pozycji", "siedem pozycji", "7 wierszy", "7 pozycji na kwicie"
    const lineCountMatch = raw.match(/(\d+)\s*(?:pozycji|pozycje|pozycja|wierszy|wiersze|wiersz|sztuk pozycji)/i);
    if (lineCountMatch) {
      result.declaredLineCount = parseInt(lineCountMatch[1], 10);
    } else {
      const wordMap: Record<string, number> = {
        'jedna': 1, 'jeden': 1, 'dwa': 2, 'dwie': 2, 'trzy': 3, 'cztery': 4,
        'pięć': 5, 'piec': 5, 'sześć': 6, 'szesc': 6, 'siedem': 7, 'osiem': 8,
        'dziewięć': 9, 'dziewiec': 9, 'dziesięć': 10, 'dziesiec': 10
      };
      for (const [word, val] of Object.entries(wordMap)) {
        if (new RegExp(`\\b${word}\\s+pozycji`, 'i').test(raw)) {
          result.declaredLineCount = val;
          break;
        }
      }
    }

    // 2. Wykrycie towaru kotwiczącego: np. "w tym 6 płyt OSB", "6 płyt osb", "w tym 27 profili"
    // Usuwamy frazę z liczbą pozycji (np. "2 pozycje"), aby nie została mylnie uznana za towar kotwiczący
    const rawForAnchor = raw.replace(/\b\d+\s*(?:pozycji|pozycje|pozycja|wierszy|wiersze|wiersz|sztuk pozycji)\b[,.\s]*/gi, ' ');
    const anchorMatch = rawForAnchor.match(/(?:w tym|w tym jest|oraz|głównie|glownie)\s*(\d+(?:[.,]\d+)?)\s*(?:szt\.?|sztuk|płyt|plyt|opakowań|opak|paczek|metrów|mb|rolek)?\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,35})/i)
      || rawForAnchor.match(/(\d+(?:[.,]\d+)?)\s*(?:szt\.?|sztuk|płyt|plyt|opakowań|opak|paczek|metrów|mb|rolek)?\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,35})/i);

    if (anchorMatch) {
      const qtyStr = anchorMatch[1].replace(',', '.');
      result.anchorItemQuantity = parseFloat(qtyStr);
      result.anchorItemName = anchorMatch[2].trim().replace(/\s+(na|dla|budowa|kielce|debica).*$/i, '');
    } else {
      const nameOnlyMatch = rawForAnchor.match(/(?:w tym|w tym jest|oraz|głównie|glownie)\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]{3,40})/i);
      if (nameOnlyMatch) {
        result.anchorItemName = nameOnlyMatch[1].trim().replace(/\s+(na|dla|budowa|kielce|debica).*$/i, '');
      }
    }

    // 3. Wykrycie budowy: np. "na Kielce", "dla Kielce Przychodnia", "na TC H400"
    const siteMatch = raw.match(/(?:na\s+budow[ęeia]|na|do|budow[aęe]|plac)\s+([A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ -]+?)(?:,|\.|\b\d|\bw tym|$)/i);
    if (siteMatch) {
      result.siteHint = siteMatch[1].trim();
    }

    // 4. Wykrycie dostawcy: np. "CMB", "CMB Dębica", "SIG", "Castorama", "Ogrodnik"
    const vendorMatch = raw.match(/\b(CMB(?:\s+D[ęe]bica)?|SIG|Castorama|Leroy|Bricoman|Brico|MFO|Ogrodnik(?:\s+Ruciak)?)\b/i);
    if (vendorMatch) {
      result.vendorHint = vendorMatch[1].trim();
    }

    return result;
  }

  /**
   * Główna procedura weryfikacji sumy kontrolnej i kotwicy z uwzględnieniem konfigurowalnych tolerancji
   */
  static verify(input: VoiceAnchorInput): DriverAuditInfo {
    const {
      driverText,
      driverAudioRef,
      driverName,
      wzItems,
      wzVendorName,
      wzTargetSite,
      wzSiteMatchStatus,
      wzSiteCandidates,
      anchorItems,
      matchedByExactWzRef = false,
      policy = DEFAULT_BIURO_MATCHING_POLICY,
    } = input;

    if (!driverText || driverText.trim().length === 0) {
      return {
        verification_method: 'NONE',
        is_physically_confirmed: false,
        verdict_reason: 'Brak meldunku głosowego kierowcy w systemie.',
        driver_name: driverName,
      };
    }

    const parsed = this.parseDeclaration(driverText);
    const actualLineCount = wzItems.length;
    const declaredLineCount = parsed.declaredLineCount;

    // ── KROK 0: Zgodność Kontekstu (Dostawca / Budowa) ──
    let contextMatched = true;
    let contextMismatchReason = '';

    if (parsed.vendorHint && wzVendorName) {
      const vendorHintUpper = parsed.vendorHint.toUpperCase();
      const wzVendorUpper = wzVendorName.toUpperCase();
      if (!wzVendorUpper.includes(vendorHintUpper)) {
        contextMatched = false;
        contextMismatchReason += `Niezgodność dostawcy: meldunek "${parsed.vendorHint}" vs WZ "${wzVendorName}". `;
      }
    }

    if (parsed.siteHint && wzTargetSite) {
      const siteHintCan = canonicalizeSiteText(parsed.siteHint);
      const wzSiteCan = canonicalizeSiteText(wzTargetSite);
      const directSubMatch = wzSiteCan.includes(siteHintCan) || siteHintCan.includes(wzSiteCan);

      const hintTokens = tokenizeSiteText(parsed.siteHint);
      const wzTokens = tokenizeSiteText(wzTargetSite);
      const allHintTokensInWz =
        hintTokens.length > 0 &&
        hintTokens.every(ht => wzTokens.includes(ht) || wzTokens.some(wt => wt.includes(ht)));

      let candidateOrAmbiguousMatch = false;
      if (
        !directSubMatch &&
        !allHintTokensInWz &&
        (wzSiteMatchStatus === 'AMBIGUOUS' || wzSiteMatchStatus === 'UNMATCHED')
      ) {
        if (wzSiteCandidates && wzSiteCandidates.length > 0) {
          const candMatch = matchSiteFromHint(parsed.siteHint, wzSiteCandidates);
          if (candMatch.status === 'MATCHED' || candMatch.candidates.length > 0) {
            candidateOrAmbiguousMatch = true;
          }
        }
        if (!candidateOrAmbiguousMatch && hintTokens.some(ht => wzTokens.includes(ht))) {
          candidateOrAmbiguousMatch = true;
        }
      }

      if (!directSubMatch && !allHintTokensInWz && !candidateOrAmbiguousMatch) {
        contextMatched = false;
        contextMismatchReason += `Niezgodność budowy: meldunek "${parsed.siteHint}" vs WZ "${wzTargetSite}". `;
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
        verdict_reason: `❌ Odrzucono powiązanie: ${contextMismatchReason}`,
        driver_name: driverName,
      };
    }

    // ── KROK 1: Suma Kontrolna Wierszy z Konfigurowalną Tolerancją ──
    const maxDiscrepancy = policy.voice_rules.max_row_count_discrepancy ?? 1;
    const allowMissingCount = policy.voice_rules.allow_missing_row_count_declaration ?? true;

    let lineCountMatched = true;
    let lineCountDifference = 0;

    if (declaredLineCount !== undefined) {
      lineCountDifference = Math.abs(actualLineCount - declaredLineCount);
      lineCountMatched = lineCountDifference <= maxDiscrepancy;
    } else {
      // Kierowca nie podał liczby wierszy
      lineCountMatched = allowMissingCount;
    }

    let lineCountWarning: string | null = null;
    if (declaredLineCount !== undefined && !lineCountMatched) {
      lineCountWarning = `⚠️ UWAGA HITL: Przekroczono tolerancję wierszy (kierowca: ${declaredLineCount}, WZ: ${actualLineCount}, różnica: ${lineCountDifference}, maks: ${maxDiscrepancy}).`;
    }

    // ── KROK 2: Test Towaru Kotwiczącego z Tolerancją Ilościową ──
    const anchorTolerancePct = policy.voice_rules.anchor_quantity_tolerance_pct ?? 5.0;
    let anchorMatched = false;
    let anchorItemFoundName: string | undefined;

    const firstStructuredAnchor = Array.isArray(anchorItems) && anchorItems.length > 0 ? anchorItems[0] : undefined;
    const effectiveAnchorName = firstStructuredAnchor?.name || parsed.anchorItemName;
    const effectiveAnchorQty =
      firstStructuredAnchor !== undefined
        ? (typeof firstStructuredAnchor.quantity === 'number' && Number.isFinite(firstStructuredAnchor.quantity)
            ? firstStructuredAnchor.quantity
            : undefined)
        : parsed.anchorItemQuantity;

    const matchAnchorStem = (wzItemName: string, anchorName: string): boolean => {
      const norm = (s: string) =>
        s
          .toUpperCase()
          .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => ({ 'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N', 'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z' }[ch] || ch))
          .replace(/[^A-Z0-9]+/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(t => t.length >= 3);

      const wzTokens = norm(wzItemName);
      const aTokens = norm(anchorName);
      if (wzTokens.length === 0 || aTokens.length === 0) return false;

      const lev1 = (a: string, b: string): boolean => {
        if (Math.abs(a.length - b.length) > 1) return false;
        const m = a.length;
        const n = b.length;
        const dp = Array.from({ length: n + 1 }, (_, j) => j);
        for (let i = 1; i <= m; i++) {
          let prev = dp[0];
          dp[0] = i;
          for (let j = 1; j <= n; j++) {
            const temp = dp[j];
            dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
            prev = temp;
          }
        }
        return dp[n] <= 1;
      };

      return aTokens.some(at =>
        wzTokens.some(wt => {
          if (wt === at || wt.includes(at) || at.includes(wt)) return true;
          const minLen = Math.min(wt.length, at.length);
          if (minLen >= 4 && wt.slice(0, 4) === at.slice(0, 4)) return true;
          return minLen >= 5 && lev1(wt, at);
        })
      );
    };

    if (effectiveAnchorName) {
      for (const item of wzItems) {
        if (matchAnchorStem(item.name, effectiveAnchorName)) {
          anchorItemFoundName = item.name;
          if (effectiveAnchorQty === undefined) {
            // Kierowca podał tylko nazwę przykładowego towaru bez ilości — nie odrzucamy przez verifyQuantityMatch!
            anchorMatched = true;
            break;
          }
          const isQtyMatch = DeterministicMathEngine.verifyQuantityMatch(
            effectiveAnchorQty,
            item.quantity,
            anchorTolerancePct
          );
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
          verdict_reason: `⚠️ ALERT HITL: Rozbieżność Towaru Kotwiczącego. Kierowca zgłosił: "${effectiveAnchorQty !== undefined ? `${effectiveAnchorQty}x ` : ''}${effectiveAnchorName}", na kwicie WZ brak zgodnej pozycji.`,
          driver_name: driverName,
        };
      }
    } else {
      anchorMatched = true;
    }

    // ── KROK 3: Sukces z Raportem Zastosowanych Reguł Tolerancji ──
    const summaryNotes: string[] = [];
    if (declaredLineCount !== undefined) {
      if (declaredLineCount === actualLineCount) {
        summaryNotes.push(`Suma wierszy zgodna co do sztuki (${actualLineCount})`);
      } else if (lineCountMatched) {
        summaryNotes.push(`Różnica ${lineCountDifference} wierszy mieści się w tolerancji ±${maxDiscrepancy}`);
      } else if (lineCountWarning) {
        summaryNotes.push(lineCountWarning);
      }
    } else if (allowMissingCount) {
      summaryNotes.push('Pominięto brak liczby wierszy (zgodnie z polityką)');
    }

    if (effectiveAnchorName) {
      summaryNotes.push(
        `Kotwica: ${effectiveAnchorQty !== undefined ? `${effectiveAnchorQty} ` : ''}${effectiveAnchorName} potwierdzona`
      );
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
        ? `✅ AUTO_VERIFIED (z uwagą): ${summaryNotes.join(' • ')}`
        : `✅ AUTO_VERIFIED: Przyjęcie towaru potwierdzone głosem (${summaryNotes.join(', ')}).`,
      driver_name: driverName,
    };
  }
}
