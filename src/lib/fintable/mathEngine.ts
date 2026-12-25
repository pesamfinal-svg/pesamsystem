import Big from 'big.js';
import {
  deriveDefaultAuditSkills,
  enforceMandatoryHardInvariantSkills,
  sanitizeAuditSkillIds,
} from './mathAuditSkills';
import type {
  ContractorTemplate,
  ExtractedFinancialDocument,
  FinancialLineItem,
  MathAuditSkillId,
  MathCheckDetail,
  MathMode,
  MathVerificationReport,
  VatAggregationMode,
} from './types';

// Standard Polish financial rounding (Half-Up to 2 decimal places / grosze)
Big.RM = Big.roundHalfUp;

export function round2(val: Big): number {
  return Number(val.round(2, Big.roundHalfUp).toFixed(2));
}

export function bigRound2(val: Big): Big {
  return val.round(2, Big.roundHalfUp);
}

export function fmtMoney(val: number): string {
  return val.toFixed(2).replace('.', ',');
}

/**
 * Parses Polish and international financial numbers:
 * "1 234,50 zł" -> 1234.5
 * "(40,00)" -> -40
 * "23 %" -> 23
 */
export function parsePolishNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  let cleaned = raw.trim();
  if (!cleaned) return null;

  let negative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true;
    cleaned = cleaned.slice(1, -1);
  }

  // Remove currency tokens, spaces, non-breaking spaces, %
  cleaned = cleaned
    .replace(/\s+/g, '')
    .replace(/PLN|EUR|USD|GBP|zł|zl|%/gi, '');

  // Handle comma vs dot decimal separator
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // e.g. 1.234,56
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // e.g. 1,234.56
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    cleaned = cleaned.replace(',', '.');
  }

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return negative ? -num : num;
}

/**
 * Extracts all numeric VAT rate candidates (as decimals, e.g. [0.23, 0.22]) from labels
 * including Polish KSeF compound labels like "23% lub 22%", "8% lub 7%", "5% lub 3%",
 * "stawka 23%", "23 %", "8%", "0%", "zw", "np", "oo".
 */
export function parseVatRateCandidates(label: string | number | null | undefined): {
  label: string;
  decimal: number;
  candidates: number[];
  isExempt: boolean;
} {
  if (typeof label === 'number') {
    const dec = label > 1 ? label / 100 : label;
    return {
      label: `${Math.round(dec * 100)}%`,
      decimal: dec,
      candidates: [dec],
      isExempt: dec === 0,
    };
  }
  const raw = (label ?? '').trim();
  const lower = raw.toLowerCase();
  if (
    lower === '' ||
    /^[-—–]+$/.test(lower) ||
    lower === 'brak' ||
    /\bzw\.?(?:\b|$)/.test(lower) ||
    /\bnp\.?(?:\b|$)/.test(lower) ||
    /\boo\.?(?:\b|$)/.test(lower) ||
    lower.includes('zwoln') ||
    lower.includes('nie podl') ||
    lower.includes('odwrot')
  ) {
    return { label: raw || 'zw', decimal: 0, candidates: [0], isExempt: true };
  }
  const parsed = parsePolishNumber(raw);
  if (parsed !== null) {
    const dec = parsed > 1 ? parsed / 100 : parsed;
    return {
      label: `${Math.round(dec * 100)}%`,
      decimal: dec,
      candidates: [dec],
      isExempt: dec === 0,
    };
  }

  // Handle KSeF compound labels like "23% lub 22%", "8% lub 7%", "5% lub 3%", "stawka 23%"
  const percentMatches = Array.from(raw.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g));
  const rawNums =
    percentMatches.length > 0
      ? percentMatches.map((m) => m[1])
      : Array.from(raw.matchAll(/\b(\d{1,2}(?:[.,]\d+)?)\b/g)).map((m) => m[1]);

  const candidates: number[] = [];
  for (const token of rawNums) {
    const val = Number(token.replace(',', '.'));
    if (Number.isFinite(val) && val >= 0 && val <= 100) {
      const dec = val > 1 ? val / 100 : val;
      if (!candidates.includes(dec)) {
        candidates.push(dec);
      }
    }
  }

  if (candidates.length > 0) {
    const primary = candidates[0];
    return {
      label: `${Math.round(primary * 100)}%`,
      decimal: primary,
      candidates,
      isExempt: primary === 0,
    };
  }

  return { label: raw || '0%', decimal: 0, candidates: [0], isExempt: true };
}

/**
 * Parses VAT labels like "23 %", "8%", "0%", "zw", "np", "oo", "23% lub 22%", "8% lub 7%"
 */
export function parseVatRate(label: string | number | null | undefined): {
  label: string;
  decimal: number;
  isExempt: boolean;
} {
  const res = parseVatRateCandidates(label);
  return {
    label: res.label,
    decimal: res.decimal,
    isExempt: res.isExempt,
  };
}

/**
 * Normalizes a Polish NIP (removes dashes, spaces, and PL prefix).
 */
export function normalizeNip(raw: string | null | undefined): string {
  if (!raw) return 'BRAK';
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('PL') && cleaned.length === 12) {
    return cleaned.slice(2);
  }
  return cleaned || 'BRAK';
}

function inferEffectiveMathMode(doc: ExtractedFinancialDocument): MathMode {
  if (doc.mathMode) return doc.mathMode;
  const hasNet = doc.lineItems.some((l) => l.unitNetPrice !== undefined || l.netValue !== undefined);
  const hasGross = doc.lineItems.some((l) => l.unitGrossPrice !== undefined || l.grossValue !== undefined);
  if (!hasNet && !hasGross) return 'QUANTITY_ONLY';
  if (!hasNet && hasGross) return 'BRUTTO_DRIVEN';
  return 'NETTO_DRIVEN';
}

function getLineNetBig(line: FinancialLineItem, mode: MathMode): Big {
  if (line.netValue !== undefined) {
    return new Big(line.netValue);
  }
  if (mode === 'NETTO_DRIVEN' && line.unitNetPrice !== undefined) {
    const disc = new Big(1).minus(new Big(line.discountPercent ?? 0).div(100));
    return bigRound2(new Big(line.quantity).times(line.unitNetPrice).times(disc));
  }
  if (line.grossValue !== undefined) {
    const rate = new Big(line.vatRateDecimal ?? 0);
    return bigRound2(new Big(line.grossValue).div(new Big(1).plus(rate)));
  }
  if (line.unitGrossPrice !== undefined) {
    const disc = new Big(1).minus(new Big(line.discountPercent ?? 0).div(100));
    const gross = bigRound2(new Big(line.quantity).times(line.unitGrossPrice).times(disc));
    const rate = new Big(line.vatRateDecimal ?? 0);
    return bigRound2(gross.div(new Big(1).plus(rate)));
  }
  return new Big(0);
}

function getLineGrossBig(line: FinancialLineItem, mode: MathMode): Big {
  if (line.grossValue !== undefined) {
    return new Big(line.grossValue);
  }
  if (mode === 'BRUTTO_DRIVEN' && line.unitGrossPrice !== undefined) {
    const disc = new Big(1).minus(new Big(line.discountPercent ?? 0).div(100));
    return bigRound2(new Big(line.quantity).times(line.unitGrossPrice).times(disc));
  }
  const net = getLineNetBig(line, mode);
  const vat =
    line.vatValue !== undefined
      ? new Big(line.vatValue)
      : bigRound2(net.times(line.vatRateDecimal ?? 0));
  return bigRound2(net.plus(vat));
}

const ZERO = new Big(0);
const UNIT_QTY_TOLERANCE_PER_UNIT = new Big('0.005');

interface CauseTestResult {
  passesCauseTest: boolean;
  passesScaledTolerance: boolean;
  unitNetFromLine: Big;
  unitGrossFromLine: Big;
  unitNetFromGross: Big;
  scaledTolerance: Big;
  diagnosticNote: string;
}

function runUnitPriceRoundingCauseTest(
  lineNet: Big,
  lineGross: Big,
  qty: Big,
  vatDec: Big,
  absDeltaVat: Big
): CauseTestResult {
  if (qty.eq(ZERO)) {
    return {
      passesCauseTest: false,
      passesScaledTolerance: false,
      unitNetFromLine: ZERO,
      unitGrossFromLine: ZERO,
      unitNetFromGross: ZERO,
      scaledTolerance: ZERO,
      diagnosticNote: 'Ilość pozycji wynosi 0 — nie można przeprowadzić testu ceny jednostkowej.',
    };
  }

  const unitNetFromLine = bigRound2(lineNet.div(qty));
  const unitGrossFromLine = bigRound2(lineGross.div(qty));
  const unitNetFromGross = bigRound2(unitGrossFromLine.div(new Big(1).plus(vatDec)));
  const passesCauseTest = unitNetFromLine.eq(unitNetFromGross);

  const grossMultiplier = new Big(1).plus(vatDec);
  // Exact algebraic bound when unitNet = round2(unitGross / (1 + r)):
  // |unitNet - unitGross/(1+r)| <= 0.005  =>  |(unitGross - unitNet) - unitNet*r| <= 0.005 * (1 + r) per unit,
  // plus up to 0.005 from final half-up rounding of round2(lineNet * r).
  const rawScaledTolerance = UNIT_QTY_TOLERANCE_PER_UNIT.times(grossMultiplier)
    .times(qty.abs())
    .plus(UNIT_QTY_TOLERANCE_PER_UNIT);
  const scaledTolerance = rawScaledTolerance.lt('0.01') ? new Big('0.01') : rawScaledTolerance;
  const passesScaledTolerance = absDeltaVat.lte(scaledTolerance);

  const diagParts = [
    `cena_netto_jedn (${fmtMoney(round2(unitNetFromLine))}) ${
      passesCauseTest ? '==' : '≠'
    } round(cena_brutto_jedn ${fmtMoney(round2(unitGrossFromLine))} / ${(
      1 + vatDec.toNumber()
    ).toFixed(2)}) (${fmtMoney(round2(unitNetFromGross))})`,
    `|ΔVAT| ${fmtMoney(round2(absDeltaVat))} ${
      passesScaledTolerance ? '≤' : '>'
    } tol. ${scaledTolerance.toFixed(4).replace('.', ',')} (0,005 × ${grossMultiplier
      .toFixed(2)
      .replace('.', ',')} × ${qty.abs().toString()} + 0,005)`,
  ];

  return {
    passesCauseTest,
    passesScaledTolerance,
    unitNetFromLine,
    unitGrossFromLine,
    unitNetFromGross,
    scaledTolerance,
    diagnosticNote: diagParts.join('; '),
  };
}

interface Hidden4dpCauseResult {
  passesCauseTest: boolean;
  passesScaledTolerance: boolean;
  implied4dpPrice: Big;
  scaledTolerance: Big;
  diagnosticNote: string;
}

function runHidden4dpPriceCauseTest(
  printedUnitPrice: number,
  actualTotal: Big,
  expectedTotalFrom2dp: Big,
  qty: Big,
  discFactor: Big
): Hidden4dpCauseResult {
  const denom = qty.times(discFactor);
  if (denom.eq(ZERO)) {
    return {
      passesCauseTest: false,
      passesScaledTolerance: false,
      implied4dpPrice: ZERO,
      scaledTolerance: ZERO,
      diagnosticNote: 'Ilość lub mnożnik rabatu wynosi 0 — nie można wyznaczyć ukrytej ceny 4-cyfrowej.',
    };
  }
  const implied4dpPrice = actualTotal.div(denom);
  const roundedImplied = bigRound2(implied4dpPrice);
  const printedBig = bigRound2(new Big(printedUnitPrice));
  const passesCauseTest = roundedImplied.eq(printedBig);

  const absDelta = actualTotal.minus(expectedTotalFrom2dp).abs();
  const rawTol = UNIT_QTY_TOLERANCE_PER_UNIT.times(denom.abs()).plus(UNIT_QTY_TOLERANCE_PER_UNIT);
  const scaledTolerance = rawTol.lt('0.01') ? new Big('0.01') : rawTol;
  const passesScaledTolerance = absDelta.lte(scaledTolerance);

  return {
    passesCauseTest,
    passesScaledTolerance,
    implied4dpPrice,
    scaledTolerance,
    diagnosticNote: `ukryta cena ERP ≈ ${implied4dpPrice
      .toFixed(4)
      .replace('.', ',')} zł (${passesCauseTest ? 'zaokrągla się' : 'NIE zaokrągla się'} do wydruku ${fmtMoney(
      printedUnitPrice
    )} zł); |Δ| ${fmtMoney(round2(absDelta))} ${passesScaledTolerance ? '≤' : '>'} tol. ${scaledTolerance
      .toFixed(4)
      .replace('.', ',')}`,
  };
}

/**
 * Universal Mathematical Truth Predicate for any financial document type.
 * Executes the exact deterministic audit skill profile (100% ALL-PASS required — never "3 out of 4"):
 * - WZ (priced or quantity-only)
 * - Faktura VAT (netto-driven, per-bucket or per-line VAT, multi-rate, discounts, gross-unit rounding, 4dp ERP prices)
 * - Paragon / Faktura detaliczna (brutto-driven reverse VAT)
 * - Korekta (negative quantities/deltas)
 * - Rachunek / Zwolniony (0% / exempt)
 */
export function verifyDocumentMath(
  doc: ExtractedFinancialDocument,
  skillsOrTemplate?: ContractorTemplate | MathAuditSkillId[] | null
): MathVerificationReport {
  const checks: MathCheckDetail[] = [];
  const mode = inferEffectiveMathMode(doc);

  const rawExplicitSkills = Array.isArray(skillsOrTemplate)
    ? skillsOrTemplate
    : skillsOrTemplate?.mathProfile?.auditSkillIds ?? doc.proposedMathProfile?.auditSkillIds;
  const sanitizedExplicit = sanitizeAuditSkillIds(rawExplicitSkills);
  const hasExplicitSkillProfile = sanitizedExplicit.length > 0;
  const activeSkills: MathAuditSkillId[] = hasExplicitSkillProfile
    ? enforceMandatoryHardInvariantSkills(doc, sanitizedExplicit)
    : deriveDefaultAuditSkills(doc);

  const useDiscountOnUnitPrice = activeSkills.includes('LINE_NET_DISCOUNT_ON_UNIT_PRICE');
  const useHidden4dpNetPrice = activeSkills.includes('LINE_NET_HIDDEN_4DP_UNIT_PRICE');
  const useHidden4dpGrossPrice = activeSkills.includes('LINE_GROSS_HIDDEN_4DP_UNIT_PRICE');
  const allowRoundedUnitGrossPair =
    !hasExplicitSkillProfile || activeSkills.includes('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR');
  const checkNetModeLineGrossQtyPrice =
    activeSkills.includes('LINE_GROSS_QTY_X_PRICE') || useHidden4dpGrossPrice;

  if (!doc.lineItems || doc.lineItems.length === 0) {
    return {
      isVerified: false,
      documentStatus: 'BŁĄD_DO_WERYFIKACJI',
      hasRoundingAnnotation: false,
      roundingInfoCount: 0,
      confidenceScore: 0,
      mathModeDetected: mode,
      vatAggregationDetected: doc.vatAggregationMode ?? 'PER_BUCKET',
      checks: [
        {
          id: 'doc-empty',
          scope: 'DOCUMENT',
          label: 'Obecność pozycji kosztowych',
          formula: 'count(lineItems) > 0',
          expected: '> 0',
          actual: '0',
          delta: 0,
          passed: false,
          severity: 'ERROR',
          reasonCode: 'HARD_INVARIANT_MISMATCH',
        },
      ],
      computedTotalNet: 0,
      computedTotalVat: 0,
      computedTotalGross: 0,
      deltaNet: 0,
      deltaVat: 0,
      deltaGross: 0,
      summaryMessage: 'Brak pozycji kosztowych w tabeli dokumentu.',
    };
  }

  // Case 1: Quantity-only WZ / packing slip
  if (mode === 'QUANTITY_ONLY') {
    doc.lineItems.forEach((line, idx) => {
      const validQty = Number.isFinite(line.quantity) && line.quantity !== 0;
      const passed = validQty && line.productName.trim().length > 0;
      checks.push({
        id: `qty-${idx + 1}`,
        skillId: 'LINE_QUANTITY_NONZERO_AND_NAMED',
        scope: 'LINE',
        lineNo: line.lineNo ?? idx + 1,
        targetField: 'lineItems[].quantity',
        label: `Poz. ${line.lineNo ?? idx + 1}: Ilość ilościowa (${line.unit || 'szt'})`,
        formula: 'Ilość != 0 && Nazwa != ""',
        expected: '!= 0',
        actual: String(line.quantity),
        delta: 0,
        passed,
        severity: passed ? 'PASS' : 'ERROR',
      });
    });

    const passedCount = checks.filter((c) => c.passed).length;
    const isVerified = passedCount === checks.length;
    return {
      isVerified,
      documentStatus: isVerified ? 'SPÓJNY_MATEMATYCZNIE' : 'BŁĄD_DO_WERYFIKACJI',
      hasRoundingAnnotation: false,
      roundingInfoCount: 0,
      confidenceScore: Math.round((passedCount / checks.length) * 100),
      mathModeDetected: 'QUANTITY_ONLY',
      vatAggregationDetected: 'EXEMPT',
      activeAuditSkills: ['LINE_QUANTITY_NONZERO_AND_NAMED'],
      checks,
      computedTotalNet: 0,
      computedTotalVat: 0,
      computedTotalGross: 0,
      deltaNet: 0,
      deltaVat: 0,
      deltaGross: 0,
      summaryMessage: isVerified
        ? `SPÓJNY_MATEMATYCZNIE — zweryfikowano ilościowo ${doc.lineItems.length} pozycji na dokumencie magazynowym.`
        : 'BŁĄD_DO_WERYFIKACJI — wykryto brakujące ilości lub nazwy towarów.',
    };
  }

  // Case 2 & 3: Monetary documents (NETTO_DRIVEN or BRUTTO_DRIVEN)
  let sumLineNet = new Big(0);
  let sumLineVatDirect = new Big(0);
  let sumLineGross = new Big(0);
  let allHardInvariantsPassed = true;

  const bucketNetMap = new Map<
    string,
    {
      rate: number;
      net: Big;
      gross: Big;
      lineVat: Big;
      hasRoundingInfo: boolean;
      hasLineError: boolean;
    }
  >();

  doc.lineItems.forEach((line, idx) => {
    const lineNo = line.lineNo ?? idx + 1;
    const qty = new Big(line.quantity);
    const discPct = new Big(line.discountPercent ?? 0);
    const discFactor = new Big(1).minus(discPct.div(100));
    const vatDec = new Big(line.vatRateDecimal ?? 0);
    const bucketKey = line.vatRateLabel || `${Math.round(vatDec.times(100).toNumber())}%`;

    let lineHasRoundingInfo = false;
    let lineHasError = false;

    if (mode === 'NETTO_DRIVEN') {
      const lineNet = getLineNetBig(line, mode);
      const hasGrossAnchoredReverseVat =
        typeof line.grossValue === 'number' &&
        Number.isFinite(line.grossValue) &&
        typeof line.vatValue === 'number' &&
        Number.isFinite(line.vatValue) &&
        typeof line.netValue === 'number' &&
        Number.isFinite(line.netValue) &&
        vatDec.gt(ZERO) &&
        bigRound2(new Big(line.netValue).plus(line.vatValue)).eq(
          bigRound2(new Big(line.grossValue))
        ) &&
        bigRound2(
          new Big(line.grossValue).times(vatDec).div(new Big(1).plus(vatDec))
        )
          .minus(bigRound2(new Big(line.vatValue)))
          .abs()
          .lte(new Big(0.01));

      if (line.unitNetPrice !== undefined && line.netValue !== undefined) {
        const expectedNet = useDiscountOnUnitPrice
          ? bigRound2(qty.times(bigRound2(new Big(line.unitNetPrice).times(discFactor))))
          : bigRound2(qty.times(line.unitNetPrice).times(discFactor));
        const actualNet = bigRound2(new Big(line.netValue));
        const delta = actualNet.minus(expectedNet).abs();
        const discText = discPct.gt(0) ? ` × (1 - ${discPct.toString()}%)` : '';
        const pricingSkillId: MathAuditSkillId = useHidden4dpNetPrice
          ? 'LINE_NET_HIDDEN_4DP_UNIT_PRICE'
          : useDiscountOnUnitPrice
            ? 'LINE_NET_DISCOUNT_ON_UNIT_PRICE'
            : 'LINE_NET_QTY_X_PRICE';

        if (delta.eq(ZERO)) {
          checks.push({
            id: `line-net-${lineNo}`,
            skillId: pricingSkillId,
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Wartość netto`,
            formula: useDiscountOnUnitPrice && discPct.gt(0)
              ? `${qty.toString()} × round2(${fmtMoney(line.unitNetPrice)}${discText})`
              : `${qty.toString()} × ${fmtMoney(line.unitNetPrice)}${discText}`,
            expected: fmtMoney(round2(expectedNet)),
            actual: fmtMoney(round2(actualNet)),
            delta: 0,
            passed: true,
            severity: 'PASS',
          });
        } else if (useHidden4dpNetPrice) {
          const hiddenCause = runHidden4dpPriceCauseTest(
            line.unitNetPrice,
            actualNet,
            expectedNet,
            qty,
            discFactor
          );
          const ok4dp = hiddenCause.passesCauseTest && hiddenCause.passesScaledTolerance;
          if (!ok4dp) {
            allHardInvariantsPassed = false;
            lineHasError = true;
          } else {
            lineHasRoundingInfo = true;
          }
          const net4dpCheck: MathCheckDetail = {
            id: `line-net-${lineNo}`,
            skillId: 'LINE_NET_HIDDEN_4DP_UNIT_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Wartość netto (cena 4-cyfrowa ERP)`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitNetPrice)}${discText}`,
            expected: fmtMoney(round2(expectedNet)),
            actual: fmtMoney(round2(actualNet)),
            delta: round2(delta),
            passed: ok4dp,
            severity: ok4dp ? 'INFO' : 'ERROR',
            reasonCode: ok4dp ? 'HIDDEN_4DP_UNIT_PRICE' : 'CAUSE_TEST_FAILED',
            diagnosticNote: hiddenCause.diagnosticNote,
          };
          checks.push(net4dpCheck);
        } else if (hasGrossAnchoredReverseVat && delta.lte(new Big(0.01))) {
          lineHasRoundingInfo = true;
          checks.push({
            id: `line-net-${lineNo}`,
            skillId: 'LINE_REVERSE_NET_FROM_GROSS',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Wartość netto (liczenie „w stu” od brutto)`,
            formula: `${fmtMoney(line.grossValue ?? 0)} − VAT(${fmtMoney(line.vatValue ?? 0)})`,
            expected: fmtMoney(round2(expectedNet)),
            actual: fmtMoney(round2(actualNet)),
            delta: round2(delta),
            passed: true,
            severity: 'INFO',
            reasonCode: 'ROUNDING_AMPLIFIED_BY_QUANTITY',
            diagnosticNote:
              'Wartość netto wyznaczona od ceny/kwoty brutto metodą „w stu” (np. stacje paliw z 3-miejscową ceną netto); Netto + VAT = Brutto co do grosza.',
          });
        } else {
          allHardInvariantsPassed = false;
          lineHasError = true;
          checks.push({
            id: `line-net-${lineNo}`,
            skillId: pricingSkillId,
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Wartość netto`,
            formula: useDiscountOnUnitPrice && discPct.gt(0)
              ? `${qty.toString()} × round2(${fmtMoney(line.unitNetPrice)}${discText})`
              : `${qty.toString()} × ${fmtMoney(line.unitNetPrice)}${discText}`,
            expected: fmtMoney(round2(expectedNet)),
            actual: fmtMoney(round2(actualNet)),
            delta: round2(delta),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
          });
        }
      }

      // Optional printed gross-unit check in NETTO_DRIVEN (e.g. Ogrodnik Ruciak prints Cena sprzed. brutto & Wart. brutto)
      if (
        checkNetModeLineGrossQtyPrice &&
        line.unitGrossPrice !== undefined &&
        line.grossValue !== undefined
      ) {
        const expectedGrossFromUnit = bigRound2(qty.times(line.unitGrossPrice).times(discFactor));
        const actualGross = bigRound2(new Big(line.grossValue));
        const deltaUnitGross = actualGross.minus(expectedGrossFromUnit).abs();
        const discText = discPct.gt(0) ? ` × (1 - ${discPct.toString()}%)` : '';
        if (deltaUnitGross.eq(ZERO)) {
          checks.push({
            id: `line-gross-unit-${lineNo}`,
            skillId: useHidden4dpGrossPrice
              ? 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE'
              : 'LINE_GROSS_QTY_X_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Ilość × Cena brutto`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGrossFromUnit)),
            actual: fmtMoney(round2(actualGross)),
            delta: 0,
            passed: true,
            severity: 'PASS',
          });
        } else if (useHidden4dpGrossPrice) {
          const hiddenCause = runHidden4dpPriceCauseTest(
            line.unitGrossPrice,
            actualGross,
            expectedGrossFromUnit,
            qty,
            discFactor
          );
          const ok4dp = hiddenCause.passesCauseTest && hiddenCause.passesScaledTolerance;
          if (!ok4dp) {
            allHardInvariantsPassed = false;
            lineHasError = true;
          } else {
            lineHasRoundingInfo = true;
          }
          const gross4dpCheck: MathCheckDetail = {
            id: `line-gross-unit-${lineNo}`,
            skillId: 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Ilość × Cena brutto (4-cyfrowa ERP)`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGrossFromUnit)),
            actual: fmtMoney(round2(actualGross)),
            delta: round2(deltaUnitGross),
            passed: ok4dp,
            severity: ok4dp ? 'INFO' : 'ERROR',
            reasonCode: ok4dp ? 'HIDDEN_4DP_UNIT_PRICE' : 'CAUSE_TEST_FAILED',
            diagnosticNote: hiddenCause.diagnosticNote,
          };
          checks.push(gross4dpCheck);
        } else {
          allHardInvariantsPassed = false;
          lineHasError = true;
          checks.push({
            id: `line-gross-unit-${lineNo}`,
            skillId: 'LINE_GROSS_QTY_X_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Ilość × Cena brutto`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGrossFromUnit)),
            actual: fmtMoney(round2(actualGross)),
            delta: round2(deltaUnitGross),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
          });
        }
      }

      const expectedLineVat = bigRound2(lineNet.times(vatDec));
      const actualLineVat =
        line.vatValue !== undefined ? bigRound2(new Big(line.vatValue)) : expectedLineVat;
      const lineGrossForCheck =
        line.grossValue !== undefined
          ? bigRound2(new Big(line.grossValue))
          : bigRound2(lineNet.plus(actualLineVat));

      // Hard invariant pkt 2 for line: Netto_pozycji + VAT_pozycji == Brutto_pozycji (0 tolerance)
      let lineGrossHardOk = true;
      if (line.grossValue !== undefined) {
        const expectedGross = bigRound2(lineNet.plus(actualLineVat));
        const actualGross = bigRound2(new Big(line.grossValue));
        const deltaGross = actualGross.minus(expectedGross).abs();
        lineGrossHardOk = deltaGross.eq(ZERO);
        if (!lineGrossHardOk) {
          allHardInvariantsPassed = false;
          lineHasError = true;
        }
        checks.push({
          id: `line-gross-${lineNo}`,
          skillId: 'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
          scope: 'LINE',
          lineNo,
          targetField: 'lineItems[].grossValue',
          label: `Poz. ${lineNo}: Wartość brutto`,
          formula: `${fmtMoney(round2(lineNet))} + ${fmtMoney(round2(actualLineVat))}`,
          expected: fmtMoney(round2(expectedGross)),
          actual: fmtMoney(round2(actualGross)),
          delta: round2(deltaGross),
          passed: lineGrossHardOk,
          severity: lineGrossHardOk ? 'PASS' : 'ERROR',
          reasonCode: lineGrossHardOk ? undefined : 'HARD_INVARIANT_MISMATCH',
        });
      }

      if (line.vatValue !== undefined) {
        const actualVat = bigRound2(new Big(line.vatValue));
        const deltaVat = actualVat.minus(expectedLineVat).abs();

        if (deltaVat.eq(ZERO)) {
          checks.push({
            id: `line-vat-${lineNo}`,
            skillId: activeSkills.includes('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR')
              ? 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR'
              : 'LINE_VAT_STRICT_NET_X_RATE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].vatValue',
            label: `Poz. ${lineNo}: Kwota VAT (${line.vatRateLabel})`,
            formula: `${fmtMoney(round2(lineNet))} × ${vatDec.times(100).toString()}%`,
            expected: fmtMoney(round2(expectedLineVat)),
            actual: fmtMoney(round2(actualVat)),
            delta: 0,
            passed: true,
            severity: 'PASS',
          });
        } else if (allowRoundedUnitGrossPair) {
          // Stage 1 & Stage 3 cause test before flagging ERROR
          const cause = runUnitPriceRoundingCauseTest(
            lineNet,
            lineGrossForCheck,
            qty,
            vatDec,
            deltaVat
          );
          const qualifiesForRoundingInfo =
            cause.passesCauseTest && cause.passesScaledTolerance && lineGrossHardOk;

          if (qualifiesForRoundingInfo || (hasGrossAnchoredReverseVat && deltaVat.lte(new Big(0.01)))) {
            lineHasRoundingInfo = true;
            const infoCheck: MathCheckDetail = {
              id: `line-vat-${lineNo}`,
              skillId: qualifiesForRoundingInfo
                ? 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR'
                : 'LINE_REVERSE_NET_FROM_GROSS',
              scope: 'LINE',
              lineNo,
              targetField: 'lineItems[].vatValue',
              label: `Poz. ${lineNo}: Kwota VAT (${line.vatRateLabel})`,
              formula: `${fmtMoney(round2(lineNet))} × ${vatDec.times(100).toString()}%`,
              expected: fmtMoney(round2(expectedLineVat)),
              actual: fmtMoney(round2(actualVat)),
              delta: round2(deltaVat),
              passed: true,
              severity: 'INFO',
              reasonCode: 'ROUNDING_AMPLIFIED_BY_QUANTITY',
              diagnosticNote: qualifiesForRoundingInfo
                ? cause.diagnosticNote
                : 'Kwota VAT wyliczona metodą „w stu” od wartości brutto (Brutto × stawka / (1 + stawka)); Netto + VAT = Brutto co do grosza.',
            };
            checks.push(infoCheck);
          } else {
            lineHasError = true;
            const reasonCode = !lineGrossHardOk
              ? 'HARD_INVARIANT_MISMATCH'
              : !cause.passesCauseTest
                ? 'CAUSE_TEST_FAILED'
                : 'EXCEEDS_SCALED_TOLERANCE';
            checks.push({
              id: `line-vat-${lineNo}`,
              skillId: 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
              scope: 'LINE',
              lineNo,
              targetField: 'lineItems[].vatValue',
              label: `Poz. ${lineNo}: Kwota VAT (${line.vatRateLabel})`,
              formula: `${fmtMoney(round2(lineNet))} × ${vatDec.times(100).toString()}%`,
              expected: fmtMoney(round2(expectedLineVat)),
              actual: fmtMoney(round2(actualVat)),
              delta: round2(deltaVat),
              passed: false,
              severity: 'ERROR',
              reasonCode,
              diagnosticNote: cause.diagnosticNote,
            });
          }
        } else {
          // Contractor template explicitly requires LINE_VAT_STRICT_NET_X_RATE (no unit-price rounding allowed)
          lineHasError = true;
          checks.push({
            id: `line-vat-${lineNo}`,
            skillId: 'LINE_VAT_STRICT_NET_X_RATE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].vatValue',
            label: `Poz. ${lineNo}: Kwota VAT (${line.vatRateLabel})`,
            formula: `${fmtMoney(round2(lineNet))} × ${vatDec.times(100).toString()}%`,
            expected: fmtMoney(round2(expectedLineVat)),
            actual: fmtMoney(round2(actualVat)),
            delta: round2(deltaVat),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
            diagnosticNote:
              'Wzorzec kontrahenta wymaga ścisłego VAT pozycji (LINE_VAT_STRICT_NET_X_RATE, Δ = 0,00 zł).',
          });
        }
      }

      sumLineNet = sumLineNet.plus(lineNet);
      sumLineVatDirect = sumLineVatDirect.plus(actualLineVat);
      sumLineGross = sumLineGross.plus(
        line.grossValue !== undefined ? new Big(line.grossValue) : lineNet.plus(actualLineVat)
      );

      const prev = bucketNetMap.get(bucketKey) ?? {
        rate: vatDec.toNumber(),
        net: new Big(0),
        gross: new Big(0),
        lineVat: new Big(0),
        hasRoundingInfo: false,
        hasLineError: false,
      };
      bucketNetMap.set(bucketKey, {
        rate: vatDec.toNumber(),
        net: prev.net.plus(lineNet),
        gross: prev.gross.plus(
          line.grossValue !== undefined ? new Big(line.grossValue) : lineNet.plus(actualLineVat)
        ),
        lineVat: prev.lineVat.plus(actualLineVat),
        hasRoundingInfo: prev.hasRoundingInfo || lineHasRoundingInfo,
        hasLineError: prev.hasLineError || lineHasError,
      });
    } else {
      // BRUTTO_DRIVEN
      const lineGross = getLineGrossBig(line, mode);
      if (line.unitGrossPrice !== undefined && line.grossValue !== undefined) {
        const expectedGross = bigRound2(qty.times(line.unitGrossPrice).times(discFactor));
        const actualGross = bigRound2(new Big(line.grossValue));
        const delta = actualGross.minus(expectedGross).abs();
        const discText = discPct.gt(0) ? ` × (1 - ${discPct.toString()}%)` : '';
        if (delta.eq(ZERO)) {
          checks.push({
            id: `line-gross-${lineNo}`,
            skillId: useHidden4dpGrossPrice
              ? 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE'
              : 'LINE_GROSS_QTY_X_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Wartość brutto`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGross)),
            actual: fmtMoney(round2(actualGross)),
            delta: 0,
            passed: true,
            severity: 'PASS',
          });
        } else if (useHidden4dpGrossPrice) {
          const hiddenCause = runHidden4dpPriceCauseTest(
            line.unitGrossPrice,
            actualGross,
            expectedGross,
            qty,
            discFactor
          );
          const ok4dp = hiddenCause.passesCauseTest && hiddenCause.passesScaledTolerance;
          if (!ok4dp) {
            allHardInvariantsPassed = false;
            lineHasError = true;
          } else {
            lineHasRoundingInfo = true;
          }
          const gross4dpCheck: MathCheckDetail = {
            id: `line-gross-${lineNo}`,
            skillId: 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Wartość brutto (cena 4-cyfrowa ERP)`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGross)),
            actual: fmtMoney(round2(actualGross)),
            delta: round2(delta),
            passed: ok4dp,
            severity: ok4dp ? 'INFO' : 'ERROR',
            reasonCode: ok4dp ? 'HIDDEN_4DP_UNIT_PRICE' : 'CAUSE_TEST_FAILED',
            diagnosticNote: hiddenCause.diagnosticNote,
          };
          checks.push(gross4dpCheck);
        } else {
          allHardInvariantsPassed = false;
          lineHasError = true;
          checks.push({
            id: `line-gross-${lineNo}`,
            skillId: 'LINE_GROSS_QTY_X_PRICE',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Wartość brutto`,
            formula: `${qty.toString()} × ${fmtMoney(line.unitGrossPrice)}${discText}`,
            expected: fmtMoney(round2(expectedGross)),
            actual: fmtMoney(round2(actualGross)),
            delta: round2(delta),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
          });
        }
      }

      const reverseNet = bigRound2(lineGross.div(new Big(1).plus(vatDec)));
      const reverseVat = bigRound2(lineGross.minus(reverseNet));
      const actualNetBig =
        line.netValue !== undefined ? bigRound2(new Big(line.netValue)) : reverseNet;
      const actualVatBig =
        line.vatValue !== undefined ? bigRound2(new Big(line.vatValue)) : reverseVat;

      // Hard invariant Netto + VAT == Brutto when all 3 are provided
      let lineGrossHardOk = true;
      if (line.netValue !== undefined && line.vatValue !== undefined) {
        const sumNV = bigRound2(actualNetBig.plus(actualVatBig));
        const deltaHard = lineGross.minus(sumNV).abs();
        lineGrossHardOk = deltaHard.eq(ZERO);
        if (!lineGrossHardOk) {
          allHardInvariantsPassed = false;
          lineHasError = true;
          checks.push({
            id: `line-identity-${lineNo}`,
            skillId: 'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].grossValue',
            label: `Poz. ${lineNo}: Netto + VAT = Brutto`,
            formula: `${fmtMoney(round2(actualNetBig))} + ${fmtMoney(round2(actualVatBig))}`,
            expected: fmtMoney(round2(sumNV)),
            actual: fmtMoney(round2(lineGross)),
            delta: round2(deltaHard),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
          });
        }
      }

      if (line.netValue !== undefined) {
        const delta = actualNetBig.minus(reverseNet).abs();
        if (delta.eq(ZERO)) {
          checks.push({
            id: `line-revnet-${lineNo}`,
            skillId: 'LINE_REVERSE_NET_FROM_GROSS',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Netto (od brutto)`,
            formula: `${fmtMoney(round2(lineGross))} / (1 + ${vatDec.toString()})`,
            expected: fmtMoney(round2(reverseNet)),
            actual: fmtMoney(round2(actualNetBig)),
            delta: 0,
            passed: true,
            severity: 'PASS',
          });
        } else if (allowRoundedUnitGrossPair) {
          const deltaVat = actualVatBig.minus(reverseVat).abs();
          const cause = runUnitPriceRoundingCauseTest(
            actualNetBig,
            lineGross,
            qty,
            vatDec,
            deltaVat
          );
          if (cause.passesCauseTest && cause.passesScaledTolerance && lineGrossHardOk) {
            lineHasRoundingInfo = true;
            const infoCheck: MathCheckDetail = {
              id: `line-revnet-${lineNo}`,
              skillId: 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
              scope: 'LINE',
              lineNo,
              targetField: 'lineItems[].netValue',
              label: `Poz. ${lineNo}: Netto (od brutto)`,
              formula: `${fmtMoney(round2(lineGross))} / (1 + ${vatDec.toString()})`,
              expected: fmtMoney(round2(reverseNet)),
              actual: fmtMoney(round2(actualNetBig)),
              delta: round2(delta),
              passed: true,
              severity: 'INFO',
              reasonCode: 'ROUNDING_AMPLIFIED_BY_QUANTITY',
              diagnosticNote: cause.diagnosticNote,
            };
            checks.push(infoCheck);
          } else {
            lineHasError = true;
            checks.push({
              id: `line-revnet-${lineNo}`,
              skillId: 'LINE_REVERSE_NET_FROM_GROSS',
              scope: 'LINE',
              lineNo,
              targetField: 'lineItems[].netValue',
              label: `Poz. ${lineNo}: Netto (od brutto)`,
              formula: `${fmtMoney(round2(lineGross))} / (1 + ${vatDec.toString()})`,
              expected: fmtMoney(round2(reverseNet)),
              actual: fmtMoney(round2(actualNetBig)),
              delta: round2(delta),
              passed: false,
              severity: 'ERROR',
              reasonCode: !lineGrossHardOk
                ? 'HARD_INVARIANT_MISMATCH'
                : !cause.passesCauseTest
                  ? 'CAUSE_TEST_FAILED'
                  : 'EXCEEDS_SCALED_TOLERANCE',
              diagnosticNote: cause.diagnosticNote,
            });
          }
        } else {
          lineHasError = true;
          checks.push({
            id: `line-revnet-${lineNo}`,
            skillId: 'LINE_REVERSE_NET_FROM_GROSS',
            scope: 'LINE',
            lineNo,
            targetField: 'lineItems[].netValue',
            label: `Poz. ${lineNo}: Netto (od brutto)`,
            formula: `${fmtMoney(round2(lineGross))} / (1 + ${vatDec.toString()})`,
            expected: fmtMoney(round2(reverseNet)),
            actual: fmtMoney(round2(actualNetBig)),
            delta: round2(delta),
            passed: false,
            severity: 'ERROR',
            reasonCode: 'HARD_INVARIANT_MISMATCH',
          });
        }
      }

      sumLineGross = sumLineGross.plus(lineGross);
      sumLineNet = sumLineNet.plus(actualNetBig);
      sumLineVatDirect = sumLineVatDirect.plus(actualVatBig);

      const prev = bucketNetMap.get(bucketKey) ?? {
        rate: vatDec.toNumber(),
        net: new Big(0),
        gross: new Big(0),
        lineVat: new Big(0),
        hasRoundingInfo: false,
        hasLineError: false,
      };
      bucketNetMap.set(bucketKey, {
        rate: vatDec.toNumber(),
        net: prev.net.plus(actualNetBig),
        gross: prev.gross.plus(lineGross),
        lineVat: prev.lineVat.plus(actualVatBig),
        hasRoundingInfo: prev.hasRoundingInfo || lineHasRoundingInfo,
        hasLineError: prev.hasLineError || lineHasError,
      });
    }
  });

  // Compute bucketed totals (Polish VAT Act Art. 106e standard)
  let bucketTotalNet = new Big(0);
  let bucketTotalVat = new Big(0);
  let bucketTotalGross = new Big(0);

  bucketNetMap.forEach((b) => {
    if (mode === 'NETTO_DRIVEN') {
      const bNet = bigRound2(b.net);
      const bVat = bigRound2(bNet.times(b.rate));
      const bGross = bigRound2(bNet.plus(bVat));
      bucketTotalNet = bucketTotalNet.plus(bNet);
      bucketTotalVat = bucketTotalVat.plus(bVat);
      bucketTotalGross = bucketTotalGross.plus(bGross);
    } else {
      const bGross = bigRound2(b.gross);
      const bVat = bigRound2(bGross.times(b.rate).div(new Big(1).plus(b.rate)));
      const bNet = bigRound2(bGross.minus(bVat));
      bucketTotalNet = bucketTotalNet.plus(bNet);
      bucketTotalVat = bucketTotalVat.plus(bVat);
      bucketTotalGross = bucketTotalGross.plus(bGross);
    }
  });

  // Global discount adjustment if present
  const globalDisc = new Big(doc.summary.globalDiscountAmount ?? 0);
  const adjustedNet = bigRound2(
    (mode === 'NETTO_DRIVEN' ? sumLineNet : bucketTotalNet).minus(globalDisc)
  );

  // Determine which VAT aggregation mode matches the document summary best
  const hasPerLineVatValues = doc.lineItems.every((l) => l.vatValue !== undefined);
  const hasPerLineGrossValues = doc.lineItems.every((l) => l.grossValue !== undefined);

  let vatMode: VatAggregationMode = doc.vatAggregationMode ?? 'PER_BUCKET';
  const allZeroVat = Array.from(bucketNetMap.values()).every((b) => b.rate === 0);
  const hasSummaryTotalNet =
    typeof doc.summary.totalNet === 'number' && Number.isFinite(doc.summary.totalNet);
  const hasSummaryTotalVat =
    typeof doc.summary.totalVat === 'number' && Number.isFinite(doc.summary.totalVat);
  const hasSummaryTotalGross =
    typeof doc.summary.totalGross === 'number' && Number.isFinite(doc.summary.totalGross);

  if (allZeroVat && (!hasSummaryTotalVat || doc.summary.totalVat === 0)) {
    vatMode = 'EXEMPT';
  } else if (hasSummaryTotalVat) {
    const docVat = bigRound2(new Big(doc.summary.totalVat!));
    const diffBucket = docVat.minus(bucketTotalVat).abs();
    const diffLine = docVat.minus(sumLineVatDirect).abs();
    if (doc.vatAggregationMode === 'PER_BUCKET' && diffBucket.lte(diffLine)) {
      vatMode = 'PER_BUCKET';
    } else if (doc.vatAggregationMode === 'PER_LINE' && diffLine.lte(diffBucket) && hasPerLineVatValues) {
      vatMode = 'PER_LINE';
    } else {
      vatMode = diffLine.lt(diffBucket) && hasPerLineVatValues ? 'PER_LINE' : 'PER_BUCKET';
    }
  }

  const computedVat =
    vatMode === 'PER_LINE' ? bigRound2(sumLineVatDirect) : bigRound2(bucketTotalVat);
  const computedNet = mode === 'NETTO_DRIVEN' ? adjustedNet : bigRound2(sumLineNet);
  const computedGross =
    hasPerLineGrossValues || mode === 'BRUTTO_DRIVEN'
      ? bigRound2(sumLineGross)
      : bigRound2(computedNet.plus(computedVat));

  // Document-level hard invariants (pkt 2 — zero tolerance co do grosza)
  let deltaNet = 0;
  let deltaVat = 0;
  let deltaGross = 0;

  if (hasSummaryTotalNet) {
    const actualNet = bigRound2(new Big(doc.summary.totalNet!));
    const dNet = actualNet.minus(computedNet).abs();
    deltaNet = round2(actualNet.minus(computedNet));
    const passed = dNet.eq(ZERO);
    if (!passed) allHardInvariantsPassed = false;
    checks.push({
      id: 'doc-total-net',
      skillId: 'DOC_SUM_NET_EQ_TOTAL_NET',
      scope: 'DOCUMENT',
      targetField: 'summary.totalNet',
      label: 'Suma kolumny Netto vs Razem Netto',
      formula:
        'Σ(Netto_pozycji)' + (globalDisc.gt(0) ? ` - ${fmtMoney(round2(globalDisc))}` : ''),
      expected: fmtMoney(round2(computedNet)),
      actual: fmtMoney(doc.summary.totalNet!),
      delta: round2(dNet),
      passed,
      severity: passed ? 'PASS' : 'ERROR',
      reasonCode: passed ? undefined : 'HARD_INVARIANT_MISMATCH',
    });
  }

  if (hasSummaryTotalVat) {
    const actualVat = bigRound2(new Big(doc.summary.totalVat!));
    // If line VAT values exist, pkt 2 requires Σ(VAT_pozycji) == Razem_VAT co do grosza
    const expectedVatForCheck = hasPerLineVatValues ? bigRound2(sumLineVatDirect) : computedVat;
    const dVat = actualVat.minus(expectedVatForCheck).abs();
    deltaVat = round2(actualVat.minus(expectedVatForCheck));
    const passed = dVat.eq(ZERO);
    if (!passed) allHardInvariantsPassed = false;
    checks.push({
      id: 'doc-total-vat',
      skillId: 'DOC_SUM_VAT_EQ_TOTAL_VAT',
      scope: 'DOCUMENT',
      targetField: 'summary.totalVat',
      label: hasPerLineVatValues
        ? 'Suma kolumny VAT pozycji vs Razem VAT'
        : `Suma VAT (${vatMode === 'PER_LINE' ? 'od pozycji' : 'wg stawek'}) vs Razem VAT`,
      formula: hasPerLineVatValues ? 'Σ(VAT_pozycji)' : 'Σ(round2(Netto_stawki × Stawka))',
      expected: fmtMoney(round2(expectedVatForCheck)),
      actual: fmtMoney(doc.summary.totalVat!),
      delta: round2(dVat),
      passed,
      severity: passed ? 'PASS' : 'ERROR',
      reasonCode: passed ? undefined : 'HARD_INVARIANT_MISMATCH',
    });
  }

  if (hasSummaryTotalGross) {
    const actualGross = bigRound2(new Big(doc.summary.totalGross!));
    if (hasPerLineGrossValues) {
      const expectedLineGrossSum = bigRound2(sumLineGross);
      const dLineGross = actualGross.minus(expectedLineGrossSum).abs();
      const passedLineGross = dLineGross.eq(ZERO);
      if (!passedLineGross) allHardInvariantsPassed = false;
      checks.push({
        id: 'doc-sum-line-gross',
        skillId: 'DOC_SUM_GROSS_EQ_TOTAL_GROSS',
        scope: 'DOCUMENT',
        targetField: 'summary.totalGross',
        label: 'Suma kolumny Brutto pozycji vs Razem Brutto',
        formula: 'Σ(Brutto_pozycji)',
        expected: fmtMoney(round2(expectedLineGrossSum)),
        actual: fmtMoney(doc.summary.totalGross!),
        delta: round2(dLineGross),
        passed: passedLineGross,
        severity: passedLineGross ? 'PASS' : 'ERROR',
        reasonCode: passedLineGross ? undefined : 'HARD_INVARIANT_MISMATCH',
      });
    }

    const expectedFinalGross = bigRound2(computedNet.plus(computedVat));
    const dGross = actualGross.minus(expectedFinalGross).abs();
    deltaGross = round2(actualGross.minus(expectedFinalGross));
    const passedGross = dGross.eq(ZERO);
    if (!passedGross) allHardInvariantsPassed = false;
    checks.push({
      id: 'doc-total-gross',
      skillId: 'DOC_SUM_GROSS_EQ_TOTAL_GROSS',
      scope: 'DOCUMENT',
      targetField: 'summary.totalGross',
      label: 'Weryfikacja końcowa Brutto (Netto + VAT)',
      formula: `${fmtMoney(round2(computedNet))} + ${fmtMoney(round2(computedVat))}`,
      expected: fmtMoney(round2(expectedFinalGross)),
      actual: fmtMoney(doc.summary.totalGross!),
      delta: round2(dGross),
      passed: passedGross,
      severity: passedGross ? 'PASS' : 'ERROR',
      reasonCode: passedGross ? undefined : 'HARD_INVARIANT_MISMATCH',
    });
  }

  // Hard invariant pkt 2: Razem_Netto + Razem_VAT == Razem_Brutto (0 tolerance)
  if (hasSummaryTotalNet && hasSummaryTotalVat && hasSummaryTotalGross) {
    const declaredSum = bigRound2(new Big(doc.summary.totalNet!).plus(doc.summary.totalVat!));
    const declaredGross = bigRound2(new Big(doc.summary.totalGross!));
    const dDeclared = declaredGross.minus(declaredSum).abs();
    const passed = dDeclared.eq(ZERO);
    if (!passed) allHardInvariantsPassed = false;
    checks.push({
      id: 'doc-declared-identity',
      skillId: 'DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS',
      scope: 'DOCUMENT',
      targetField: 'summary.totalGross',
      label: 'Tożsamość podsumowania (Razem Netto + Razem VAT = Razem Brutto)',
      formula: `${fmtMoney(doc.summary.totalNet!)} + ${fmtMoney(doc.summary.totalVat!)}`,
      expected: fmtMoney(round2(declaredSum)),
      actual: fmtMoney(doc.summary.totalGross!),
      delta: round2(dDeclared),
      passed,
      severity: passed ? 'PASS' : 'ERROR',
      reasonCode: passed ? undefined : 'HARD_INVARIANT_MISMATCH',
    });
  }

  // Verify declared summary.vatBuckets if present (placed after hard invariants so we know allHardInvariantsPassed)
  if (doc.summary.vatBuckets && doc.summary.vatBuckets.length > 0) {
    doc.summary.vatBuckets.forEach((b, idx) => {
      const bKey = b.vatRateLabel || `${Math.round(b.vatRateDecimal * 100)}%`;
      const bucketLineInfo = bucketNetMap.get(bKey);
      const expectedVat = bigRound2(new Big(b.netTotal).times(b.vatRateDecimal));
      const actualBucketVat = bigRound2(new Big(b.vatTotal));
      const deltaVatBucket = actualBucketVat.minus(expectedVat).abs();

      if (deltaVatBucket.eq(ZERO)) {
        checks.push({
          id: `bucket-vat-${idx}`,
          skillId: 'BUCKET_VAT_STRICT_PER_RATE',
          scope: 'BUCKET',
          targetField: 'summary.vatBuckets[].vatTotal',
          label: `Stawka ${b.vatRateLabel}: Podatek VAT`,
          formula: `${fmtMoney(b.netTotal)} × ${Math.round(b.vatRateDecimal * 100)}%`,
          expected: fmtMoney(round2(expectedVat)),
          actual: fmtMoney(b.vatTotal),
          delta: 0,
          passed: true,
          severity: 'PASS',
        });
      } else {
        const lineVatSumMatchesBucket =
          bucketLineInfo !== undefined &&
          bigRound2(bucketLineInfo.lineVat).minus(actualBucketVat).abs().eq(ZERO);
        const perLineSumBound = new Big(
          Math.max(0.01, Math.round(doc.lineItems.length * 0.005 * 100) / 100)
        );
        const perLineRoundingMatches =
          (vatMode === 'PER_LINE' || mode === 'BRUTTO_DRIVEN') &&
          deltaVatBucket.lte(perLineSumBound);
        const explainedByLineRounding =
          allHardInvariantsPassed &&
          lineVatSumMatchesBucket &&
          (bucketLineInfo.hasRoundingInfo || perLineRoundingMatches) &&
          !bucketLineInfo.hasLineError;

        const bucketCheck: MathCheckDetail = {
          id: `bucket-vat-${idx}`,
          skillId: 'BUCKET_VAT_STRICT_PER_RATE',
          scope: 'BUCKET',
          targetField: 'summary.vatBuckets[].vatTotal',
          label: `Stawka ${b.vatRateLabel}: Podatek VAT`,
          formula: `${fmtMoney(b.netTotal)} × ${Math.round(b.vatRateDecimal * 100)}%`,
          expected: fmtMoney(round2(expectedVat)),
          actual: fmtMoney(b.vatTotal),
          delta: round2(deltaVatBucket),
          passed: explainedByLineRounding,
          severity: explainedByLineRounding ? 'INFO' : 'ERROR',
          reasonCode: explainedByLineRounding
            ? 'ROUNDING_AMPLIFIED_BY_QUANTITY'
            : 'HARD_INVARIANT_MISMATCH',
          diagnosticNote: explainedByLineRounding
            ? `Σ(VAT pozycji w stawce ${b.vatRateLabel}) = ${fmtMoney(
                b.vatTotal
              )} (zgodne co do grosza); różnica względem Netto × ${Math.round(
                b.vatRateDecimal * 100
              )}% pochodzi wyłącznie z zaokrągleń cen jednostkowych pozycji.`
            : undefined,
        };
        if (!explainedByLineRounding) {
          allHardInvariantsPassed = false;
        }
        checks.push(bucketCheck);
      }

      const expectedGross = bigRound2(new Big(b.netTotal).plus(b.vatTotal));
      const deltaGrossBucket = bigRound2(new Big(b.grossTotal)).minus(expectedGross).abs();
      const bucketGrossPassed = deltaGrossBucket.eq(ZERO);
      if (!bucketGrossPassed) allHardInvariantsPassed = false;
      checks.push({
        id: `bucket-gross-${idx}`,
        skillId: 'BUCKET_VAT_STRICT_PER_RATE',
        scope: 'BUCKET',
        targetField: 'summary.vatBuckets[].grossTotal',
        label: `Stawka ${b.vatRateLabel}: Netto + VAT = Brutto`,
        formula: `${fmtMoney(b.netTotal)} + ${fmtMoney(b.vatTotal)}`,
        expected: fmtMoney(round2(expectedGross)),
        actual: fmtMoney(b.grossTotal),
        delta: round2(deltaGrossBucket),
        passed: bucketGrossPassed,
        severity: bucketGrossPassed ? 'PASS' : 'ERROR',
        reasonCode: bucketGrossPassed ? undefined : 'HARD_INVARIANT_MISMATCH',
      });
    });
  }

  // Note: candidateRoundingChecks already passed their own line-level hard invariant
  // (netValue + vatValue == grossValue) and exact algebraic cause test. Do NOT corrupt them
  // into fake line ERRORs when a document-level vertical sum fails (e.g. due to a skipped row),
  // because allHardInvariantsPassed === false already guarantees isVerified === false and
  // keeps Stage 3 math-repair focused on the real discrepancy (missing rows / sum delta).
  const roundingInfoChecks = checks.filter((c) => c.severity === 'INFO');
  const errorChecks = checks.filter((c) => !c.passed || c.severity === 'ERROR');
  const isVerified = checks.length > 0 && allHardInvariantsPassed && errorChecks.length === 0;
  const documentStatus = isVerified ? 'SPÓJNY_MATEMATYCZNIE' : 'BŁĄD_DO_WERYFIKACJI';
  const hasRoundingAnnotation = isVerified && roundingInfoChecks.length > 0;
  const passedCount = checks.filter((c) => c.passed).length;
  const confidenceScore = checks.length > 0 ? Math.round((passedCount / checks.length) * 100) : 0;

  // Compute exact unique list of skills actually executed in this audit (100% must pass for approval)
  const executedSkillSet = new Set<MathAuditSkillId>(activeSkills);
  for (const c of checks) {
    if (c.skillId) executedSkillSet.add(c.skillId);
  }
  if (
    hasRoundingAnnotation &&
    executedSkillSet.has('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR') &&
    !hasExplicitSkillProfile
  ) {
    executedSkillSet.delete('LINE_VAT_STRICT_NET_X_RATE');
  }
  const finalActiveSkills = Array.from(executedSkillSet);

  let summaryMessage: string;
  if (isVerified && hasRoundingAnnotation) {
    summaryMessage = `SPÓJNY_MATEMATYCZNIE — 100% testów zaliczonych (${passedCount}/${checks.length}; adnotacja zaokrągleń ERP w ${roundingInfoChecks.length} poz./stawkach). Wszystkie twarde sumy Netto, VAT i Brutto zgadzają się co do grosza.`;
  } else if (isVerified) {
    summaryMessage = `SPÓJNY_MATEMATYCZNIE — 100% testów zaliczonych (${passedCount}/${checks.length} równań poziomych i pionowych) dla dokumentu ${doc.documentType} (${mode}).`;
  } else {
    summaryMessage = `BŁĄD_DO_WERYFIKACJI — zaliczono ${passedCount}/${checks.length} testów (wymagane 100%); wykryto ${errorChecks.length} błędów: ${errorChecks
      .map((c) => `${c.label} (oczekiwano ${c.expected}, na dokumencie ${c.actual})`)
      .join('; ')}.`;
  }

  return {
    isVerified,
    documentStatus,
    hasRoundingAnnotation,
    roundingInfoCount: roundingInfoChecks.length,
    confidenceScore,
    mathModeDetected: mode,
    vatAggregationDetected: vatMode,
    activeAuditSkills: finalActiveSkills,
    checks,
    computedTotalNet: round2(computedNet),
    computedTotalVat: round2(computedVat),
    computedTotalGross: round2(computedGross),
    deltaNet,
    deltaVat,
    deltaGross,
    summaryMessage,
  };
}
