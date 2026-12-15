import Big from 'big.js';
import type {
  ExtractedFinancialDocument,
  FinancialLineItem,
  FormulaRowEvaluation,
  MathFormulaRule,
  VatBucketSummary,
} from './types';

function round2(n: Big): Big {
  return n.round(2, Big.roundHalfUp);
}

type Token =
  | { type: 'NUMBER'; value: string }
  | { type: 'IDENT'; value: string }
  | { type: 'OP'; value: '+' | '-' | '*' | '/' }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' }
  | { type: 'COMMA' };

function sanitizeExpression(rawExpr: string): string {
  // Strip explanatory notes after formulas (e.g., "grossValue - netValue (test przyczyny: ...)")
  let cleaned = rawExpr.replace(/\s*\(test przyczyny:[\s\S]*$/i, '').trim();
  // Replace Unicode math operators with ASCII
  cleaned = cleaned
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.');
  // Remove leading "field =" if AI wrote "netValue = quantity * unitNetPrice"
  cleaned = cleaned.replace(/^[a-zA-Z0-9_.\[\]]+\s*=\s*/, '');
  return cleaned.trim();
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      tokens.push({ type: 'NUMBER', value: numStr });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_.\[\]]/.test(expr[i])) {
        ident += expr[i++];
      }
      tokens.push({ type: 'IDENT', value: ident });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA' });
      i++;
      continue;
    }
    throw new Error(`Nieznany znak we wzorze: "${ch}"`);
  }
  return tokens;
}

export interface EvalContext {
  doc: ExtractedFinancialDocument;
  line?: FinancialLineItem;
  bucket?: VatBucketSummary;
  derivedLineFields?: Partial<Record<string, Big>>;
}

function resolveIdentifier(name: string, ctx: EvalContext): Big {
  const key = name.trim();
  const normalizedKey = key.replace(/^lineItems\[\]\./, '').replace(/^summary\./, '');

  if (ctx.line) {
    const readOptionalLineField = (val: number | undefined, fieldName: string): Big => {
      if (val !== undefined && val !== null && Number.isFinite(val)) {
        return new Big(val);
      }
      const derived = ctx.derivedLineFields?.[fieldName];
      if (derived !== undefined) {
        return derived;
      }
      throw new Error(`Brak wartości pola "${fieldName}" na pozycji ${ctx.line?.lineNo ?? ''}`);
    };

    switch (normalizedKey) {
      case 'quantity':
        return readOptionalLineField(ctx.line.quantity, 'quantity');
      case 'unitNetPrice':
        return readOptionalLineField(ctx.line.unitNetPrice, 'unitNetPrice');
      case 'unitGrossPrice':
        return readOptionalLineField(ctx.line.unitGrossPrice, 'unitGrossPrice');
      case 'discountPercent':
        return new Big(ctx.line.discountPercent ?? 0);
      case 'vatRateDecimal':
        return new Big(ctx.line.vatRateDecimal ?? 0);
      case 'netValue':
        return readOptionalLineField(ctx.line.netValue, 'netValue');
      case 'vatValue':
        return readOptionalLineField(ctx.line.vatValue, 'vatValue');
      case 'grossValue':
        return readOptionalLineField(ctx.line.grossValue, 'grossValue');
      default:
        break;
    }
  }

  if (ctx.bucket) {
    if (normalizedKey === 'bucketNet' || normalizedKey === 'netTotal') {
      return new Big(ctx.bucket.netTotal ?? 0);
    }
    if (normalizedKey === 'vatRateDecimal') {
      return new Big(ctx.bucket.vatRateDecimal ?? 0);
    }
    if (normalizedKey === 'vatTotal') {
      return new Big(ctx.bucket.vatTotal ?? 0);
    }
    if (normalizedKey === 'grossTotal') {
      return new Big(ctx.bucket.grossTotal ?? 0);
    }
  }

  switch (normalizedKey) {
    case 'totalNet':
      if (ctx.doc.summary.totalNet === undefined) throw new Error('Brak summary.totalNet');
      return new Big(ctx.doc.summary.totalNet);
    case 'totalVat':
      if (ctx.doc.summary.totalVat === undefined) throw new Error('Brak summary.totalVat');
      return new Big(ctx.doc.summary.totalVat);
    case 'totalGross':
      if (ctx.doc.summary.totalGross === undefined) throw new Error('Brak summary.totalGross');
      return new Big(ctx.doc.summary.totalGross);
    case 'globalDiscountAmount':
      return new Big(ctx.doc.summary.globalDiscountAmount ?? 0);
    default:
      throw new Error(`Nieobsługiwana zmienna we wzorze: "${name}"`);
  }
}

/**
 * Safely parses and evaluates a mathematical expression string using exact big.js decimal arithmetic.
 */
export function evaluateFormulaExpression(rawExpr: string, ctx: EvalContext): Big | null {
  try {
    const cleaned = sanitizeExpression(rawExpr);
    if (!cleaned) return null;
    const tokens = tokenize(cleaned);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpression = (): Big => {
      let left = parseTerm();
      while (peek()?.type === 'OP' && (peek() as { value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: 'OP'; value: '+' | '-' }).value;
        const right = parseTerm();
        left = op === '+' ? left.plus(right) : left.minus(right);
      }
      return left;
    };

    const parseTerm = (): Big => {
      let left = parseUnary();
      while (peek()?.type === 'OP' && (peek() as { value: string }).value.match(/^[*/]$/)) {
        const op = (consume() as { type: 'OP'; value: '*' | '/' }).value;
        const right = parseUnary();
        if (op === '*') {
          left = left.times(right);
        } else {
          if (right.eq(0)) throw new Error('Dzielenie przez zero');
          left = left.div(right);
        }
      }
      return left;
    };

    const parseUnary = (): Big => {
      const t = peek();
      if (t?.type === 'OP' && (t.value === '+' || t.value === '-')) {
        consume();
        const val = parseUnary();
        return t.value === '-' ? val.times(-1) : val;
      }
      return parsePrimary();
    };

    const parseSumBlock = (): Big => {
      // Find balanced inner expression inside SUM(...)
      const startPos = pos;
      let depth = 1;
      let endPos = pos;
      while (endPos < tokens.length && depth > 0) {
        if (tokens[endPos].type === 'LPAREN') depth++;
        else if (tokens[endPos].type === 'RPAREN') depth--;
        if (depth === 0) break;
        endPos++;
      }
      if (depth !== 0) throw new Error('Niedomknięty nawias SUM(...)');
      const innerTokens = tokens.slice(startPos, endPos);
      pos = endPos + 1; // skip closing ')'

      const innerRaw = innerTokens
        .map((tk) =>
          tk.type === 'LPAREN'
            ? '('
            : tk.type === 'RPAREN'
              ? ')'
              : tk.type === 'COMMA'
                ? ','
                : tk.value
        )
        .join(' ');

      const usesBuckets = /bucketNet|vatBuckets/i.test(innerRaw);
      if (usesBuckets) {
        // Group line items or use vatBuckets
        const buckets: VatBucketSummary[] =
          ctx.doc.summary.vatBuckets.length > 0
            ? ctx.doc.summary.vatBuckets
            : Object.values(
                ctx.doc.lineItems.reduce<Record<string, VatBucketSummary>>((acc, item) => {
                  const key = item.vatRateLabel || '23%';
                  if (!acc[key]) {
                    acc[key] = {
                      vatRateLabel: key,
                      vatRateDecimal: item.vatRateDecimal,
                      netTotal: 0,
                      vatTotal: 0,
                      grossTotal: 0,
                    };
                  }
                  acc[key].netTotal += item.netValue ?? 0;
                  acc[key].vatTotal += item.vatValue ?? 0;
                  acc[key].grossTotal += item.grossValue ?? 0;
                  return acc;
                }, {})
              );

        let sum = new Big(0);
        for (const b of buckets) {
          const val = evaluateFormulaExpression(innerRaw, { doc: ctx.doc, bucket: b });
          if (val === null) throw new Error('Nie udało się wyliczyć składnika koszyka VAT');
          sum = sum.plus(val);
        }
        return sum;
      }

      let sum = new Big(0);
      for (const line of ctx.doc.lineItems) {
        const val = evaluateFormulaExpression(innerRaw, { doc: ctx.doc, line });
        if (val === null) throw new Error('Nie udało się wyliczyć składnika pozycji');
        sum = sum.plus(val);
      }
      return sum;
    };

    const parsePrimary = (): Big => {
      const t = peek();
      if (!t) throw new Error('Nieoczekiwany koniec wzoru');
      if (t.type === 'NUMBER') {
        consume();
        return new Big(t.value);
      }
      if (t.type === 'LPAREN') {
        consume();
        const val = parseExpression();
        const close = consume();
        if (close?.type !== 'RPAREN') throw new Error('Brak nawiasu zamykającego');
        return val;
      }
      if (t.type === 'IDENT') {
        consume();
        if (peek()?.type === 'LPAREN') {
          const fnName = t.value.toLowerCase();
          consume(); // '('
          if (fnName === 'sum') {
            return parseSumBlock();
          }
          const arg = parseExpression();
          const close = consume();
          if (close?.type !== 'RPAREN') throw new Error(`Brak ')' po ${t.value}`);
          if (fnName === 'round2' || fnName === 'round') {
            return round2(arg);
          }
          if (fnName === 'abs') {
            return arg.abs();
          }
          throw new Error(`Nieobsługiwana funkcja: ${t.value}`);
        }
        return resolveIdentifier(t.value, ctx);
      }
      throw new Error('Nieprawidłowy token we wzorze');
    };

    const result = parseExpression();
    if (pos < tokens.length) {
      throw new Error('Nadmiarowe tokeny na końcu wzoru');
    }
    return result;
  } catch {
    return null;
  }
}

export function normalizeFormulaExpression(expr: string): string {
  return sanitizeExpression(expr)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/lineitems\[\]\./g, '')
    .replace(/summary\./g, '');
}

export function normalizeTargetField(raw: string): string {
  const key = raw.trim();
  switch (key) {
    case 'netValue':
      return 'lineItems[].netValue';
    case 'vatValue':
      return 'lineItems[].vatValue';
    case 'grossValue':
      return 'lineItems[].grossValue';
    case 'unitNetPrice':
      return 'lineItems[].unitNetPrice';
    case 'unitGrossPrice':
      return 'lineItems[].unitGrossPrice';
    case 'quantity':
      return 'lineItems[].quantity';
    case 'totalNet':
      return 'summary.totalNet';
    case 'totalVat':
      return 'summary.totalVat';
    case 'totalGross':
      return 'summary.totalGross';
    default:
      return key;
  }
}

export function readTargetFieldActualValue(
  doc: ExtractedFinancialDocument,
  targetField: string,
  lineIndex = 0
): number | null {
  const line = doc.lineItems[lineIndex];
  const canonical = normalizeTargetField(targetField);
  switch (canonical) {
    case 'lineItems[].netValue':
      return line?.netValue ?? null;
    case 'lineItems[].vatValue':
      return line?.vatValue ?? null;
    case 'lineItems[].grossValue':
      return line?.grossValue ?? null;
    case 'lineItems[].unitNetPrice':
      return line?.unitNetPrice ?? null;
    case 'lineItems[].unitGrossPrice':
      return line?.unitGrossPrice ?? null;
    case 'lineItems[].quantity':
      return line?.quantity ?? null;
    case 'summary.totalNet':
      return doc.summary.totalNet ?? null;
    case 'summary.totalVat':
      return doc.summary.totalVat ?? null;
    case 'summary.totalGross':
      return doc.summary.totalGross ?? null;
    default:
      return null;
  }
}

export interface EvaluatedRuleSample {
  evaluatedValue: number;
  actualValue: number;
  delta: number;
  matchesAllRowsWithinTolerance: boolean;
  maxDeltaAcrossRows: number;
  rowBreakdown: FormulaRowEvaluation[];
}

function derivePeerLineFields(
  doc: ExtractedFinancialDocument,
  line: FinancialLineItem,
  peerLineFormulas: MathFormulaRule[],
  excludeCanonicalTarget: string
): Partial<Record<string, Big>> {
  const derived: Partial<Record<string, Big>> = {};
  if (peerLineFormulas.length === 0) return derived;

  for (const peer of peerLineFormulas) {
    const peerTarget = normalizeTargetField(peer.targetField);
    if (!peerTarget.startsWith('lineItems[].') || peerTarget === excludeCanonicalTarget) continue;
    const shortField = peerTarget.replace(/^lineItems\[\]\./, '');
    const rawExisting = (line as unknown as Record<string, unknown>)[shortField];
    if (typeof rawExisting === 'number' && Number.isFinite(rawExisting)) continue;

    const val = evaluateFormulaExpression(peer.expression, {
      doc,
      line,
      derivedLineFields: derived,
    });
    if (val !== null) {
      derived[shortField] = val;
    }
  }
  return derived;
}

export function evaluateRuleAgainstDocument(
  targetField: string,
  expression: string,
  doc: ExtractedFinancialDocument,
  allowedPerUnitTolerance = 0,
  peerLineFormulas: MathFormulaRule[] = []
): EvaluatedRuleSample | null {
  const canonical = normalizeTargetField(targetField);
  if (canonical.startsWith('lineItems[].')) {
    if (doc.lineItems.length === 0) return null;
    let firstEval: number | null = null;
    let firstActual: number | null = null;
    let firstDelta = 0;
    let maxDelta = 0;
    let allMatch = true;
    const rowBreakdown: FormulaRowEvaluation[] = [];

    for (let i = 0; i < doc.lineItems.length; i++) {
      const line = doc.lineItems[i];
      const derivedLineFields = derivePeerLineFields(doc, line, peerLineFormulas, canonical);
      const evaluatedBig = evaluateFormulaExpression(expression, {
        doc,
        line,
        derivedLineFields,
      });
      const actual = readTargetFieldActualValue(doc, canonical, i);
      if (evaluatedBig === null || actual === null) return null;
      const evalRounded = Number(round2(evaluatedBig).toFixed(2));
      const delta = Number(new Big(evalRounded).minus(new Big(actual)).abs().toFixed(2));
      const rowTol =
        canonical === 'lineItems[].vatValue' && allowedPerUnitTolerance > 0
          ? Number(
              new Big(allowedPerUnitTolerance)
                .times(new Big(1).plus(line.vatRateDecimal ?? 0))
                .times(Math.abs(line.quantity))
                .plus(allowedPerUnitTolerance)
                .toFixed(4)
            )
          : 0;

      const rowMatched = delta <= rowTol;
      if (!rowMatched) {
        allMatch = false;
      }
      if (delta > maxDelta) maxDelta = delta;
      rowBreakdown.push({
        lineNo: line.lineNo,
        label: `Poz. ${line.lineNo}`,
        evaluatedValue: evalRounded,
        actualValue: actual,
        delta,
        matched: rowMatched,
      });
      if (i === 0) {
        firstEval = evalRounded;
        firstActual = actual;
        firstDelta = delta;
      }
    }

    if (firstEval === null || firstActual === null) return null;
    return {
      evaluatedValue: firstEval,
      actualValue: firstActual,
      delta: firstDelta,
      matchesAllRowsWithinTolerance: allMatch,
      maxDeltaAcrossRows: maxDelta,
      rowBreakdown,
    };
  }

  const evaluatedBig = evaluateFormulaExpression(expression, { doc });
  const actual = readTargetFieldActualValue(doc, targetField);
  if (evaluatedBig === null || actual === null) return null;
  const evalRounded = Number(round2(evaluatedBig).toFixed(2));
  const delta = Number(new Big(evalRounded).minus(new Big(actual)).abs().toFixed(2));
  const matched = delta === 0;
  return {
    evaluatedValue: evalRounded,
    actualValue: actual,
    delta,
    matchesAllRowsWithinTolerance: matched,
    maxDeltaAcrossRows: delta,
    rowBreakdown: [
      {
        label: 'Razem dokument',
        evaluatedValue: evalRounded,
        actualValue: actual,
        delta,
        matched,
      },
    ],
  };
}

/**
 * Deterministically computes and saves virtual column values (columns marked columnSource === 'VIRTUAL'
 * in the contractor template JSON) for every line item right after Flash/OCR reads the printed columns.
 * Never overwrites printed values and stores derived virtual amounts in `line.virtualValues` so
 * PER_BUCKET VAT verification is never confused with physically printed per-line VAT columns.
 */
export function materializeVirtualLineFields(
  doc: ExtractedFinancialDocument,
  template?: {
    columns?: {
      canonicalField: string;
      columnSource?: 'PRINTED' | 'VIRTUAL';
      formulaExpression?: string;
    }[];
    mathProfile?: { lineFormulas?: MathFormulaRule[] };
  } | null
): ExtractedFinancialDocument {
  if (!doc.lineItems.length || doc.mathMode === 'QUANTITY_ONLY') {
    return doc;
  }

  const virtualCols = (template?.columns ?? []).filter((c) => c.columnSource === 'VIRTUAL');
  if (virtualCols.length === 0) {
    return doc;
  }

  const lineFormulas = template?.mathProfile?.lineFormulas ?? doc.proposedMathProfile?.lineFormulas ?? [];

  const updatedLines = doc.lineItems.map((line) => {
    const derived = new Map<string, Big>();
    const nextVirtualValues: Partial<Record<string, string | number>> = {
      ...(line.virtualValues ?? {}),
    };

    // Multi-pass resolution so chained virtual formulas (e.g., vatValue -> grossValue) resolve in order
    for (let pass = 0; pass < 3; pass++) {
      for (const vc of virtualCols) {
        const field = vc.canonicalField;
        if (field === 'vatRate') {
          if (line.vatRateLabel) {
            nextVirtualValues.vatRate = line.vatRateLabel;
          }
          continue;
        }
        if (derived.has(field)) continue;

        const expr =
          vc.formulaExpression ||
          lineFormulas.find((f) => normalizeTargetField(f.targetField) === `lineItems[].${field}`)
            ?.expression;
        if (!expr) continue;

        const evaluated = evaluateFormulaExpression(expr, {
          doc,
          line,
          derivedLineFields: Object.fromEntries(derived.entries()),
        });
        if (evaluated !== null) {
          const rounded = round2(evaluated);
          derived.set(field, rounded);
          nextVirtualValues[field] = Number(rounded.toFixed(2));
        }
      }
    }

    if (Object.keys(nextVirtualValues).length === 0) {
      return line;
    }

    return {
      ...line,
      virtualValues: nextVirtualValues as FinancialLineItem['virtualValues'],
    };
  });

  return {
    ...doc,
    lineItems: updatedLines,
  };
}

