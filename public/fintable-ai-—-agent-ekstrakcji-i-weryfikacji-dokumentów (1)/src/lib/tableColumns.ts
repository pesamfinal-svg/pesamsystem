import { fmtMoney } from './mathEngine';
import { mapRawHeaderToCanonical } from './templateSynthesizer';
import type {
  CanonicalColumnField,
  ContractorTemplate,
  ExtractedFinancialDocument,
} from './types';

export interface VirtualTableColumnDef {
  field: CanonicalColumnField;
  line1: string;
  line2?: string;
  fullTitle: string;
  sourceHeader?: string;
  customKey?: string;
  isVirtual: boolean;
  virtualReason?: string;
  virtualFormulaHint?: string;
  align: 'left' | 'right' | 'center';
}

const COMPACT_LABELS: Record<
  CanonicalColumnField,
  { line1: string; line2?: string; fullTitle: string; align: 'left' | 'right' | 'center' }
> = {
  lineNo: { line1: 'Lp.', fullTitle: 'Liczba porządkowa', align: 'left' },
  codePkwiu: { line1: 'Kod', fullTitle: 'Kod towaru / PKWiU', align: 'left' },
  productName: { line1: 'Nazwa towaru', fullTitle: 'Nazwa towaru / usługi', align: 'left' },
  quantity: { line1: 'Ilość', fullTitle: 'Ilość', align: 'right' },
  unit: { line1: 'J.m.', fullTitle: 'Jednostka miary', align: 'left' },
  vatRate: { line1: 'Stawka', line2: 'VAT', fullTitle: 'Stawka VAT', align: 'right' },
  unitNetPrice: { line1: 'Cena', line2: 'netto', fullTitle: 'Cena jednostkowa netto', align: 'right' },
  unitGrossPrice: { line1: 'Cena', line2: 'brutto', fullTitle: 'Cena jednostkowa brutto', align: 'right' },
  discountPercent: { line1: 'Rabat', line2: '%', fullTitle: 'Rabat %', align: 'right' },
  netValue: { line1: 'Wart.', line2: 'netto', fullTitle: 'Wartość netto', align: 'right' },
  vatValue: { line1: 'Kwota', line2: 'VAT', fullTitle: 'Kwota podatku VAT', align: 'right' },
  grossValue: { line1: 'Wart.', line2: 'brutto', fullTitle: 'Wartość brutto', align: 'right' },
  custom: { line1: 'Pole', fullTitle: 'Pole dodatkowe', align: 'left' },
};

function buildVirtualExplanation(
  field: CanonicalColumnField,
  doc: ExtractedFinancialDocument,
  template?: ContractorTemplate | null
): { reason: string; formulaHint: string } {
  const sample = doc.lineItems[0];
  const ruleExpr = template?.mathProfile?.lineFormulas.find((f) =>
    f.targetField.endsWith(`.${field}`)
  )?.expression;

  switch (field) {
    case 'vatRate': {
      const sampleProof =
        sample && sample.netValue && sample.vatValue !== undefined && sample.netValue > 0
          ? `Poz. 1: ${fmtMoney(sample.vatValue)} ÷ ${fmtMoney(sample.netValue)} = ${sample.vatRateLabel}`
          : sample && sample.unitNetPrice && sample.unitGrossPrice
            ? `Poz. 1: ${fmtMoney(sample.unitGrossPrice)} / ${fmtMoney(sample.unitNetPrice)} → ${sample.vatRateLabel}`
            : `Stawka wyliczona z relacji Netto / VAT / Brutto`;
      return {
        reason:
          'Brak kolumny ze stawką VAT na wydruku dokumentu — wartość ustalona matematycznie z pozostałych kwot.',
        formulaHint: sampleProof,
      };
    }

    case 'netValue':
      return {
        reason:
          'Brak kolumny Wartość netto na wydruku — kwota wyliczona wirtualnie z wartości brutto lub ceny netto.',
        formulaHint:
          ruleExpr ??
          (doc.mathMode === 'BRUTTO_DRIVEN'
            ? 'round2(grossValue ÷ (1 + vatRateDecimal))'
            : 'round2(quantity × unitNetPrice)'),
      };

    case 'vatValue':
      return {
        reason:
          'Brak kolumny Kwota VAT na wydruku — kwota wyliczona wirtualnie według przyjętego trybu liczenia.',
        formulaHint:
          ruleExpr ??
          (doc.mathMode === 'BRUTTO_DRIVEN'
            ? 'round2(grossValue − netValue)'
            : 'round2(netValue × vatRateDecimal)'),
      };

    case 'grossValue':
      return {
        reason:
          'Brak kolumny Wartość brutto na wydruku — kwota wyliczona wirtualnie jako suma netto i VAT.',
        formulaHint: ruleExpr ?? 'round2(netValue + vatValue)',
      };

    case 'unitNetPrice':
      return {
        reason:
          'Brak kolumny Cena netto na wydruku — przeliczono wirtualnie z ceny brutto i stawki VAT.',
        formulaHint: ruleExpr ?? 'round2(unitGrossPrice ÷ (1 + vatRateDecimal))',
      };

    case 'unitGrossPrice':
      return {
        reason:
          'Brak kolumny Cena brutto na wydruku — przeliczono wirtualnie z ceny netto i stawki VAT.',
        formulaHint: ruleExpr ?? 'round2(unitNetPrice × (1 + vatRateDecimal))',
      };

    default:
      return {
        reason:
          'Pole wirtualne uzupełnione przez system na potrzeby weryfikacji matematycznej.',
        formulaHint: ruleExpr ?? 'Wyliczono automatycznie w big.js',
      };
  }
}

/**
 * Orders table columns so physical columns match the source document left-to-right order FIRST,
 * followed by any virtual/computed columns needed for mathematical verification.
 */
export function buildOrderedTableColumns(
  doc: ExtractedFinancialDocument,
  template?: ContractorTemplate | null
): VirtualTableColumnDef[] {
  const isQuantityOnly = doc.mathMode === 'QUANTITY_ONLY';
  const isBruttoDriven = doc.mathMode === 'BRUTTO_DRIVEN';
  const hasAnyCode = doc.lineItems.some((l) => Boolean(l.codePkwiu?.trim()));
  const hasAnyDiscount = doc.lineItems.some((l) => (l.discountPercent ?? 0) > 0);

  // Build AI/schema lookup map for PRINTED headers (doc.proposedColumns takes precedence over saved template.columns)
  const schemaPrintedByHeader = new Map<
    string,
    { canonicalField: CanonicalColumnField; sourceHeader: string }
  >();
  for (const col of template?.columns ?? []) {
    if (col.columnSource === 'VIRTUAL') continue;
    const key = col.sourceHeader.trim().toLowerCase();
    if (key) {
      schemaPrintedByHeader.set(key, {
        canonicalField: col.canonicalField,
        sourceHeader: col.sourceHeader,
      });
    }
  }
  for (const col of doc.proposedColumns ?? []) {
    if (col.columnSource === 'VIRTUAL') continue;
    const key = col.sourceHeader.trim().toLowerCase();
    if (key) {
      schemaPrintedByHeader.set(key, {
        canonicalField: col.canonicalField,
        sourceHeader: col.sourceHeader,
      });
    }
  }

  const templatePrintedHeaders = (template?.columns ?? [])
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const proposedPrintedHeaders = (doc.proposedColumns ?? [])
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);

  const physicalHeaders =
    doc.rawHeaders.length > 0
      ? doc.rawHeaders
      : proposedPrintedHeaders.length > 0
        ? proposedPrintedHeaders
        : templatePrintedHeaders;

  const ordered: VirtualTableColumnDef[] = [];
  const seen = new Set<CanonicalColumnField>();
  const seenCustomKeys = new Set<string>();

  const pushCustomColumn = (header: string) => {
    const trimmed = header.trim();
    if (!trimmed) return;
    const normKey = trimmed.toLowerCase();
    if (seenCustomKeys.has(normKey)) return;
    seenCustomKeys.add(normKey);
    const words = trimmed.split(/\s+/);
    const line1 = words[0].slice(0, 12);
    const line2 = words.length > 1 ? words.slice(1).join(' ').slice(0, 14) : undefined;
    ordered.push({
      field: 'custom',
      customKey: trimmed,
      line1,
      line2,
      fullTitle: trimmed,
      sourceHeader: trimmed,
      isVirtual: false,
      align: 'left',
    });
  };

  const pushPhysical = (field: CanonicalColumnField, sourceHeader?: string) => {
    if (field === 'custom') {
      if (sourceHeader) pushCustomColumn(sourceHeader);
      return;
    }
    if (seen.has(field)) return;
    if (field === 'codePkwiu' && !hasAnyCode) return;
    if (field === 'discountPercent' && !hasAnyDiscount) return;
    if (
      isQuantityOnly &&
      field !== 'lineNo' &&
      field !== 'codePkwiu' &&
      field !== 'productName' &&
      field !== 'quantity' &&
      field !== 'unit'
    ) {
      return;
    }
    seen.add(field);
    const meta = COMPACT_LABELS[field];
    ordered.push({
      field,
      line1: meta.line1,
      line2: meta.line2,
      fullTitle: meta.fullTitle,
      sourceHeader,
      isVirtual: false,
      align: meta.align,
    });
  };

  for (const rawHeader of physicalHeaders) {
    const normHeader = rawHeader.trim().toLowerCase();
    const schemaMatch = schemaPrintedByHeader.get(normHeader);
    let mapped: CanonicalColumnField =
      schemaMatch?.canonicalField ?? mapRawHeaderToCanonical(rawHeader).canonicalField;
    // Disambiguate generic "Cena" header when document is BRUTTO_DRIVEN (only if not explicitly mapped)
    if (
      !schemaMatch &&
      mapped === 'unitNetPrice' &&
      isBruttoDriven &&
      !/netto/i.test(rawHeader) &&
      doc.lineItems.some((l) => l.unitGrossPrice !== undefined && l.unitNetPrice === undefined)
    ) {
      mapped = 'unitGrossPrice';
    }
    pushPhysical(mapped, rawHeader);
  }

  // Also append any extra customFields discovered on lineItems that were not in rawHeaders
  for (const line of doc.lineItems) {
    if (!line.customFields) continue;
    for (const key of Object.keys(line.customFields)) {
      pushCustomColumn(key);
    }
  }

  // Ensure baseline identity columns exist even if rawHeaders was sparse
  if (!seen.has('lineNo')) {
    ordered.unshift({
      field: 'lineNo',
      line1: COMPACT_LABELS.lineNo.line1,
      fullTitle: COMPACT_LABELS.lineNo.fullTitle,
      isVirtual: false,
      align: 'left',
    });
    seen.add('lineNo');
  }

  if (!seen.has('productName')) pushPhysical('productName');
  if (!seen.has('quantity')) pushPhysical('quantity');
  if (!seen.has('unit')) {
    if (physicalHeaders.length > 0) {
      ordered.push({
        field: 'unit',
        line1: COMPACT_LABELS.unit.line1,
        fullTitle: COMPACT_LABELS.unit.fullTitle,
        isVirtual: true,
        virtualReason: 'Jednostka miary uzupełniona domyślnie (brak osobnej kolumny na wydruku).',
        virtualFormulaHint: 'Domyślna jednostka pozycji',
        align: 'left',
      });
      seen.add('unit');
    } else {
      pushPhysical('unit');
    }
  }

  if (isQuantityOnly) {
    return ordered;
  }

  // First append explicitly saved VIRTUAL columns from template.columns / doc.proposedColumns
  const explicitVirtualCols = [
    ...(template?.columns ?? []).filter((c) => c.columnSource === 'VIRTUAL'),
    ...(doc.proposedColumns ?? []).filter((c) => c.columnSource === 'VIRTUAL'),
  ];
  for (const vCol of explicitVirtualCols) {
    if (vCol.canonicalField === 'custom' || seen.has(vCol.canonicalField)) continue;
    seen.add(vCol.canonicalField);
    const meta = COMPACT_LABELS[vCol.canonicalField];
    const fallbackExp = buildVirtualExplanation(vCol.canonicalField, doc, template);
    ordered.push({
      field: vCol.canonicalField,
      line1: meta.line1,
      line2: meta.line2,
      fullTitle: meta.fullTitle,
      sourceHeader: vCol.sourceHeader,
      isVirtual: true,
      virtualReason: vCol.verbalRule?.trim() || fallbackExp.reason,
      virtualFormulaHint: vCol.formulaExpression?.trim() || fallbackExp.formulaHint,
      align: meta.align,
    });
  }

  // Append derived / virtual financial columns AFTER physical document columns (fallback if schema had none)
  const hasFieldOrVirtual = (field: CanonicalColumnField): boolean =>
    doc.lineItems.some((l) => {
      if (l.virtualValues?.[field] !== undefined) return true;
      switch (field) {
        case 'unitNetPrice':
          return l.unitNetPrice !== undefined;
        case 'unitGrossPrice':
          return l.unitGrossPrice !== undefined;
        case 'netValue':
          return l.netValue !== undefined;
        case 'vatValue':
          return l.vatValue !== undefined;
        case 'grossValue':
          return l.grossValue !== undefined;
        default:
          return false;
      }
    });

  const appendVirtualIfNeeded = (field: CanonicalColumnField, shouldInclude: boolean) => {
    if (!shouldInclude || seen.has(field)) return;
    seen.add(field);
    const meta = COMPACT_LABELS[field];
    const exp = buildVirtualExplanation(field, doc, template);
    ordered.push({
      field,
      line1: meta.line1,
      line2: meta.line2,
      fullTitle: meta.fullTitle,
      isVirtual: true,
      virtualReason: exp.reason,
      virtualFormulaHint: exp.formulaHint,
      align: meta.align,
    });
  };

  if (isBruttoDriven) {
    appendVirtualIfNeeded('unitGrossPrice', hasFieldOrVirtual('unitGrossPrice'));
    appendVirtualIfNeeded('grossValue', hasFieldOrVirtual('grossValue'));
    appendVirtualIfNeeded('vatRate', true);
    appendVirtualIfNeeded('netValue', hasFieldOrVirtual('netValue'));
    appendVirtualIfNeeded('vatValue', hasFieldOrVirtual('vatValue'));
  } else {
    appendVirtualIfNeeded('unitNetPrice', hasFieldOrVirtual('unitNetPrice'));
    appendVirtualIfNeeded('netValue', hasFieldOrVirtual('netValue'));
    appendVirtualIfNeeded('unitGrossPrice', hasFieldOrVirtual('unitGrossPrice'));
    appendVirtualIfNeeded('grossValue', hasFieldOrVirtual('grossValue'));
    appendVirtualIfNeeded('vatValue', hasFieldOrVirtual('vatValue'));
    appendVirtualIfNeeded('vatRate', true);
  }

  return ordered;
}
