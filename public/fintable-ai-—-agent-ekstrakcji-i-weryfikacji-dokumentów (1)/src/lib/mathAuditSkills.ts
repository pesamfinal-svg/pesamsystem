import type {
  ExtractedFinancialDocument,
  MathAuditSkillDef,
  MathAuditSkillId,
  MathVerificationReport,
} from './types';

/**
 * Deterministic catalog of tested mathematical audit skills (functions) available to
 * the first-scan AI model and executed with big.js during every document audit.
 *
 * All active skills assigned to a contractor template MUST pass 100% (never "3 out of 4")
 * for a document to be marked SPÓJNY_MATEMATYCZNIE.
 */
export const MATH_AUDIT_SKILLS_CATALOG: readonly MathAuditSkillDef[] = [
  {
    id: 'LINE_NET_QTY_X_PRICE',
    name: 'Wiersz: Ilość × Cena netto (po rabacie linii) = Wartość netto',
    scope: 'LINE',
    category: 'PRICING',
    formula: 'netValue == round2(quantity × unitNetPrice × (1 − discountPercent / 100))',
    toleranceRule: 'Δ = 0,00 zł (bez tolerancji)',
    whenToUse:
      'Standardowe faktury i WZ liczone od cen netto, gdzie rabat (jeśli istnieje) odejmowany jest od wartości całego wiersza.',
  },
  {
    id: 'LINE_NET_DISCOUNT_ON_UNIT_PRICE',
    name: 'Wiersz: Rabat zaokrąglony na cenie jednostkowej netto',
    scope: 'LINE',
    category: 'PRICING',
    formula: 'netValue == round2(quantity × round2(unitNetPrice × (1 − discountPercent / 100)))',
    toleranceRule: 'Δ = 0,00 zł (bez tolerancji)',
    whenToUse:
      'Programy ERP, które najpierw zaokrąglają cenę jednostkową po rabacie do 2 miejsc po przecinku, a dopiero potem mnożą przez ilość.',
  },
  {
    id: 'LINE_NET_HIDDEN_4DP_UNIT_PRICE',
    name: 'Wiersz: Ukryta cena netto 3–4 miejsca po przecinku w ERP (druk 2 miejsca)',
    scope: 'LINE',
    category: 'PRICING',
    formula:
      'round2(netValue / quantity) == unitNetPrice ∧ |netValue − round2(qty × unitNetPrice)| ≤ 0,005 × |qty| + 0,005',
    toleranceRule: 'Test przyczyny: istnieje dokładna cena 4-cyfrowa zaokrąglająca się do wydrukowanej ceny netto',
    whenToUse:
      'Wyłącznie u dostawców, których ERP liczy wartość netto z ceny 3–4 cyfrowej (np. 0,5447 zł), ale na wydruku pokazuje cenę skróconą do 2 miejsc (0,54 zł).',
  },
  {
    id: 'LINE_GROSS_QTY_X_PRICE',
    name: 'Wiersz: Ilość × Cena brutto (po rabacie) = Wartość brutto',
    scope: 'LINE',
    category: 'PRICING',
    formula: 'grossValue == round2(quantity × unitGrossPrice × (1 − discountPercent / 100))',
    toleranceRule: 'Δ = 0,00 zł (bez tolerancji)',
    whenToUse:
      'Paragony, faktury detaliczne (BRUTTO_DRIVEN) oraz WZ drukujące zaokrągloną cenę jednostkową brutto i wartość brutto.',
  },
  {
    id: 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE',
    name: 'Wiersz: Ukryta cena brutto 3–4 miejsca po przecinku w ERP (druk 2 miejsca)',
    scope: 'LINE',
    category: 'PRICING',
    formula:
      'round2(grossValue / quantity) == unitGrossPrice ∧ |grossValue − round2(qty × unitGrossPrice)| ≤ 0,005 × |qty| + 0,005',
    toleranceRule: 'Test przyczyny: istnieje dokładna cena brutto 4-cyfrowa zaokrąglająca się do wydrukowanej ceny brutto',
    whenToUse:
      'Wyłącznie u dostawców liczących od cen brutto o większej precyzji w bazie ERP niż 2 miejsca pokazane na wydruku.',
  },
  {
    id: 'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
    name: 'Wiersz (twardy niezmiennik): Wartość netto + Kwota VAT = Wartość brutto',
    scope: 'LINE',
    category: 'HARD_INVARIANT',
    formula: 'netValue + vatValue == grossValue',
    toleranceRule: 'Δ = 0,00 zł (niezmiennik obowiązkowy — nie wolno wyłączyć)',
    whenToUse: 'Zawsze, gdy dokument podaje w wierszu wartość netto, VAT i brutto.',
  },
  {
    id: 'LINE_VAT_STRICT_NET_X_RATE',
    name: 'Wiersz: Kwota VAT ściśle = Wartość netto × Stawka VAT',
    scope: 'LINE',
    category: 'VAT_AND_ROUNDING',
    formula: 'vatValue == round2(netValue × vatRateDecimal)',
    toleranceRule: 'Δ = 0,00 zł (bez tolerancji)',
    whenToUse:
      'Standardowe faktury z kolumną Kwota VAT w wierszu, gdzie VAT pozycji liczony jest wprost od wartości netto linii.',
  },
  {
    id: 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
    name: 'Wiersz: Para zaokrąglonych cen jednostkowych Netto/Brutto (odchylenie VAT od ilości)',
    scope: 'LINE',
    category: 'VAT_AND_ROUNDING',
    formula:
      'unitNet == round2(unitGross / (1 + vatRate)) ∧ |vatValue − round2(netValue × vatRate)| ≤ 0,005 × (1 + vatRate) × |qty| + 0,005',
    toleranceRule: 'Ścisła granica algebraiczna zaokrąglenia ceny jednostkowej + twarde Netto + VAT = Brutto',
    whenToUse:
      'Dokumenty (np. PC-Market / Small Business / Ogrodnik Ruciak), które drukują jednocześnie zaokrągloną cenę netto i zaokrągloną cenę brutto do 2 miejsc, a VAT wiersza to Brutto − Netto.',
  },
  {
    id: 'LINE_REVERSE_NET_FROM_GROSS',
    name: 'Wiersz: Odwrotne wyliczenie Netto od Brutto (metoda „w stu”)',
    scope: 'LINE',
    category: 'VAT_AND_ROUNDING',
    formula: 'netValue == round2(grossValue / (1 + vatRateDecimal))',
    toleranceRule: 'Δ = 0,00 zł (lub test pary cen jednostkowych, jeśli włączony)',
    whenToUse: 'Paragony i faktury BRUTTO_DRIVEN podające również netto w wierszu.',
  },
  {
    id: 'LINE_QUANTITY_NONZERO_AND_NAMED',
    name: 'Wiersz (WZ ilościowe): Niezerowa ilość i niepusta nazwa towaru',
    scope: 'LINE',
    category: 'QUANTITY',
    formula: 'quantity != 0 ∧ productName.trim().length > 0',
    toleranceRule: '100% pozycji musi mieć ilość i nazwę',
    whenToUse: 'Wyłącznie dokumenty magazynowe bez kolumn cenowych (QUANTITY_ONLY).',
  },
  {
    id: 'BUCKET_VAT_STRICT_PER_RATE',
    name: 'Tabelka VAT (Art. 106e): Podatek VAT zbiorczo wg stawek',
    scope: 'BUCKET',
    category: 'VAT_AND_ROUNDING',
    formula: 'bucket.vatTotal == round2(bucket.netTotal × bucket.vatRateDecimal)',
    toleranceRule: 'Δ = 0,00 zł (lub zgodność z sumą zweryfikowanych wierszy przy zaokrągleniu jednostkowym)',
    whenToUse: 'Zawsze, gdy dokument posiada podsumowanie w rozbiciu na stawki VAT (np. W tym: 23%, 8%).',
  },
  {
    id: 'DOC_SUM_NET_EQ_TOTAL_NET',
    name: 'Podsumowanie (twardy niezmiennik): Σ Wartości netto = Razem Netto',
    scope: 'DOCUMENT',
    category: 'HARD_INVARIANT',
    formula: 'SUM(lineItems[].netValue) − globalDiscount == summary.totalNet',
    toleranceRule: 'Δ = 0,00 zł (niezmiennik obowiązkowy)',
    whenToUse: 'Wszystkie dokumenty pieniężne posiadające Razem Netto.',
  },
  {
    id: 'DOC_SUM_VAT_EQ_TOTAL_VAT',
    name: 'Podsumowanie (twardy niezmiennik): Σ VAT = Razem VAT',
    scope: 'DOCUMENT',
    category: 'HARD_INVARIANT',
    formula: 'SUM(VAT) == summary.totalVat',
    toleranceRule: 'Δ = 0,00 zł (niezmiennik obowiązkowy)',
    whenToUse: 'Wszystkie dokumenty pieniężne posiadające Razem VAT.',
  },
  {
    id: 'DOC_SUM_GROSS_EQ_TOTAL_GROSS',
    name: 'Podsumowanie (twardy niezmiennik): Σ Wartości brutto = Razem Brutto',
    scope: 'DOCUMENT',
    category: 'HARD_INVARIANT',
    formula: 'SUM(lineItems[].grossValue) == summary.totalGross',
    toleranceRule: 'Δ = 0,00 zł (niezmiennik obowiązkowy)',
    whenToUse: 'Wszystkie dokumenty pieniężne posiadające Razem Brutto.',
  },
  {
    id: 'DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS',
    name: 'Podsumowanie (twardy niezmiennik): Razem Netto + Razem VAT = Razem Brutto',
    scope: 'DOCUMENT',
    category: 'HARD_INVARIANT',
    formula: 'summary.totalNet + summary.totalVat == summary.totalGross',
    toleranceRule: 'Δ = 0,00 zł (niezmiennik obowiązkowy)',
    whenToUse: 'Wszystkie dokumenty pieniężne z pełnym podsumowaniem Netto/VAT/Brutto.',
  },
] as const;

export const VALID_MATH_AUDIT_SKILL_IDS = new Set<MathAuditSkillId>(
  MATH_AUDIT_SKILLS_CATALOG.map((s) => s.id)
);

export const MATH_AUDIT_SKILLS_BY_ID: Record<MathAuditSkillId, MathAuditSkillDef> =
  MATH_AUDIT_SKILLS_CATALOG.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<MathAuditSkillId, MathAuditSkillDef>
  );

export function sanitizeAuditSkillIds(rawIds: unknown): MathAuditSkillId[] {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set<MathAuditSkillId>();
  const valid: MathAuditSkillId[] = [];
  for (const item of rawIds) {
    const id = String(item ?? '').trim() as MathAuditSkillId;
    if (VALID_MATH_AUDIT_SKILL_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      valid.push(id);
    }
  }
  return valid;
}

/**
 * Derives the exact set of active deterministic audit skills for a document when no
 * explicit AI/template selection exists yet.
 */
export function deriveDefaultAuditSkills(
  doc: ExtractedFinancialDocument,
  mathReport?: MathVerificationReport | null
): MathAuditSkillId[] {
  if (doc.mathMode === 'QUANTITY_ONLY') {
    return ['LINE_QUANTITY_NONZERO_AND_NAMED'];
  }

  const skills: MathAuditSkillId[] = [];
  const hasLineUnitNet = doc.lineItems.some(
    (l) => l.unitNetPrice !== undefined && l.netValue !== undefined
  );
  const hasLineUnitGross = doc.lineItems.some(
    (l) => l.unitGrossPrice !== undefined && l.grossValue !== undefined
  );
  const hasLineVat = doc.lineItems.some((l) => l.vatValue !== undefined);
  const hasLineGross = doc.lineItems.some((l) => l.grossValue !== undefined);
  const hasLineNet = doc.lineItems.some((l) => l.netValue !== undefined);
  const hasBuckets = (doc.summary.vatBuckets?.length ?? 0) > 0;
  const hasRounding = Boolean(
    mathReport?.hasRoundingAnnotation ||
      doc.proposedMathProfile?.roundingPolicy === 'GROSS_UNIT_ROUNDING_ALLOWED'
  );

  if (doc.mathMode === 'BRUTTO_DRIVEN') {
    if (hasLineUnitGross) skills.push('LINE_GROSS_QTY_X_PRICE');
    if (hasLineNet) skills.push('LINE_REVERSE_NET_FROM_GROSS');
    if (hasLineNet && hasLineVat && hasLineGross) {
      skills.push('LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS');
    }
    if (hasRounding) {
      skills.push('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR');
    }
  } else {
    // NETTO_DRIVEN
    if (hasLineUnitNet) skills.push('LINE_NET_QTY_X_PRICE');
    if (hasLineUnitGross) skills.push('LINE_GROSS_QTY_X_PRICE');
    if (hasLineGross) skills.push('LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS');
    if (hasLineVat) {
      skills.push(
        hasRounding ? 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR' : 'LINE_VAT_STRICT_NET_X_RATE'
      );
    }
  }

  if (hasBuckets) skills.push('BUCKET_VAT_STRICT_PER_RATE');
  if (doc.summary.totalNet !== undefined) skills.push('DOC_SUM_NET_EQ_TOTAL_NET');
  if (doc.summary.totalVat !== undefined) skills.push('DOC_SUM_VAT_EQ_TOTAL_VAT');
  if (doc.summary.totalGross !== undefined) skills.push('DOC_SUM_GROSS_EQ_TOTAL_GROSS');
  if (
    doc.summary.totalNet !== undefined &&
    doc.summary.totalVat !== undefined &&
    doc.summary.totalGross !== undefined
  ) {
    skills.push('DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS');
  }

  return skills;
}

/**
 * Security guard: guarantees AI or user-imported JSON can NEVER turn off mandatory
 * accounting hard invariants (Netto + VAT == Brutto, vertical sums == totals).
 */
export function enforceMandatoryHardInvariantSkills(
  doc: ExtractedFinancialDocument,
  selectedIds: MathAuditSkillId[]
): MathAuditSkillId[] {
  if (doc.mathMode === 'QUANTITY_ONLY') {
    return ['LINE_QUANTITY_NONZERO_AND_NAMED'];
  }

  const ordered = [...selectedIds];
  const addIfMissing = (id: MathAuditSkillId) => {
    if (!ordered.includes(id)) ordered.push(id);
  };

  const hasLineNet = doc.lineItems.some((l) => l.netValue !== undefined);
  const hasLineVat = doc.lineItems.some((l) => l.vatValue !== undefined);
  const hasLineGross = doc.lineItems.some((l) => l.grossValue !== undefined);
  const hasLineUnitNet = doc.lineItems.some(
    (l) => l.unitNetPrice !== undefined && l.netValue !== undefined
  );
  const hasLineUnitGross = doc.lineItems.some(
    (l) => l.unitGrossPrice !== undefined && l.grossValue !== undefined
  );

  // Ensure at least one pricing skill is active when unit prices and values are printed
  if (
    doc.mathMode === 'NETTO_DRIVEN' &&
    hasLineUnitNet &&
    !ordered.includes('LINE_NET_QTY_X_PRICE') &&
    !ordered.includes('LINE_NET_DISCOUNT_ON_UNIT_PRICE') &&
    !ordered.includes('LINE_NET_HIDDEN_4DP_UNIT_PRICE')
  ) {
    addIfMissing('LINE_NET_QTY_X_PRICE');
  }
  if (
    doc.mathMode === 'BRUTTO_DRIVEN' &&
    hasLineUnitGross &&
    !ordered.includes('LINE_GROSS_QTY_X_PRICE') &&
    !ordered.includes('LINE_GROSS_HIDDEN_4DP_UNIT_PRICE')
  ) {
    addIfMissing('LINE_GROSS_QTY_X_PRICE');
  }

  // Ensure line VAT skill is active whenever line vatValue is printed
  if (
    doc.mathMode === 'NETTO_DRIVEN' &&
    hasLineVat &&
    !ordered.includes('LINE_VAT_STRICT_NET_X_RATE') &&
    !ordered.includes('LINE_VAT_ROUNDED_UNIT_GROSS_PAIR')
  ) {
    addIfMissing('LINE_VAT_STRICT_NET_X_RATE');
  }

  // Mandatory hard invariants (cannot be disabled)
  if ((doc.mathMode === 'NETTO_DRIVEN' && hasLineGross) || (hasLineNet && hasLineVat && hasLineGross)) {
    addIfMissing('LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS');
  }
  if ((doc.summary.vatBuckets?.length ?? 0) > 0) {
    addIfMissing('BUCKET_VAT_STRICT_PER_RATE');
  }
  if (doc.summary.totalNet !== undefined) addIfMissing('DOC_SUM_NET_EQ_TOTAL_NET');
  if (doc.summary.totalVat !== undefined) addIfMissing('DOC_SUM_VAT_EQ_TOTAL_VAT');
  if (doc.summary.totalGross !== undefined) addIfMissing('DOC_SUM_GROSS_EQ_TOTAL_GROSS');
  if (
    doc.summary.totalNet !== undefined &&
    doc.summary.totalVat !== undefined &&
    doc.summary.totalGross !== undefined
  ) {
    addIfMissing('DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS');
  }

  return ordered;
}

/**
 * Formats the deterministic audit skill catalog for injection into the Stage 4 AI prompt
 * so the first-scan model chooses proven tested functions before inventing custom formulas.
 */
export function buildAuditSkillsCatalogPrompt(): string {
  const lines = MATH_AUDIT_SKILLS_CATALOG.map(
    (s) =>
      `  - ${s.id} [${s.scope}/${s.category}]: ${s.formula} | Reguła: ${s.toleranceRule} | Kiedy użyć: ${s.whenToUse}`
  );
  return [
    'KATALOG DOSTĘPNYCH DETERMINISTYCZNYCH FUNKCJI AUDYTOWYCH (big.js):',
    'Zasada 100% ZGODNOŚCI: Dokument dostaje status SPÓJNY_MATEMATYCZNIE wyłącznie wtedy, gdy WSZYSTKIE (100%, nigdy 3/4) wybrane funkcje z poniższego katalogu przejdą bezbłędnie.',
    'Wybierz dokładny zestaw identyfikatorów `auditSkillIds` pasujący do mechaniki liczenia ERP tego kontrahenta (nie wybieraj funkcji z ukrytymi cenami 4-cyfrowymi ani parą zaokrąglonych cen, jeśli dokument przechodzi ściśle `Δ = 0,00`!).',
    'Ustaw `usesCustomFallbackFormula: true` WYŁĄCZNIE wtedy, gdy żaden zestaw poniższych gotowych funkcji nie pokrywa nietypowej matematyki tego dokumentu.',
    ...lines,
  ].join('\n');
}
