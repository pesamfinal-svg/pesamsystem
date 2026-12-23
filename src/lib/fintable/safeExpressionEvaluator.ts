// src/lib/fintable/safeExpressionEvaluator.ts
//
// Czysty, deterministyczny parser i ewaluator wyrażeń arkuszowych dla makr Dyrekcji.
// ZERO eval(), ZERO new Function(), ZERO dostępu do prototypów, window, process, sieci.

export type EvalValue = string | number | boolean | null;
export type EvalScope = Record<string, EvalValue | undefined>;

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
}

const MAX_EXPRESSION_LENGTH = 500;
const MAX_TOKENS = 200;
const MAX_AST_DEPTH = 40;

const BLOCKED_IDENTIFIERS = new Set([
  '__proto__',
  'prototype',
  'constructor',
  'eval',
  'function',
  'window',
  'global',
  'globalthis',
  'process',
  'require',
  'import',
  'fetch',
  'document',
]);

function tokenize(expr: string): Token[] {
  if (expr.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Wyrażenie jest zbyt długie (max ${MAX_EXPRESSION_LENGTH} znaków).`);
  }
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i += 1;
    } else if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i += 1;
    } else if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      i += 1;
    } else if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      let str = '';
      let closed = false;
      while (i < expr.length) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          str += expr[i + 1];
          i += 2;
        } else if (expr[i] === quote) {
          closed = true;
          i += 1;
          break;
        } else {
          str += expr[i];
          i += 1;
        }
      }
      if (!closed) {
        throw new Error('Niezamknięty ciąg tekstowy w wyrażeniu.');
      }
      tokens.push({ type: 'STRING', value: str });
    } else if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < expr.length && /[0-9]/.test(expr[i + 1]))) {
      let numStr = '';
      let hasDot = false;
      while (i < expr.length && (/[0-9]/.test(expr[i]) || (expr[i] === '.' && !hasDot))) {
        if (expr[i] === '.') hasDot = true;
        numStr += expr[i];
        i += 1;
      }
      tokens.push({ type: 'NUMBER', value: numStr });
    } else if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_.]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      const lower = ident.toLowerCase();
      const parts = lower.split('.');
      if (
        BLOCKED_IDENTIFIERS.has(lower) ||
        parts.some((p) => BLOCKED_IDENTIFIERS.has(p))
      ) {
        throw new Error(`Niedozwolony identyfikator w wyrażeniu: ${ident}`);
      }
      tokens.push({ type: 'IDENT', value: ident });
    } else {
      const two = expr.slice(i, i + 2);
      if (two === '>=' || two === '<=' || two === '==' || two === '!=' || two === '<>' || two === '&&' || two === '||') {
        tokens.push({ type: 'OP', value: two === '<>' ? '!=' : two });
        i += 2;
      } else if ('+-*/><=!'.includes(ch)) {
        tokens.push({ type: 'OP', value: ch === '=' ? '==' : ch });
        i += 1;
      } else {
        throw new Error(`Niedozwolony znak w wyrażeniu: ${ch}`);
      }
    }

    if (tokens.length > MAX_TOKENS) {
      throw new Error('Wyrażenie jest zbyt złożone (za dużo tokenów).');
    }
  }

  tokens.push({ type: 'EOF', value: '' });
  return tokens;
}

function toNum(v: EvalValue): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const cleaned = v.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toBool(v: EvalValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') {
    const norm = v.trim().toLowerCase();
    return norm !== '' && norm !== '0' && norm !== 'false' && norm !== 'nie';
  }
  return false;
}

function toStr(v: EvalValue): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

function resolveScopeIdentifier(scope: EvalScope, ident: string): EvalValue {
  if (Object.prototype.hasOwnProperty.call(scope, ident)) {
    const v = scope[ident];
    return v === undefined ? null : v;
  }
  // Support custom.foo <-> custom_foo alias safely
  if (ident.startsWith('custom.')) {
    const alt = `custom_${ident.slice(7)}`;
    if (Object.prototype.hasOwnProperty.call(scope, alt)) {
      const v = scope[alt];
      return v === undefined ? null : v;
    }
  }
  if (ident.startsWith('custom_')) {
    const alt = `custom.${ident.slice(7)}`;
    if (Object.prototype.hasOwnProperty.call(scope, alt)) {
      const v = scope[alt];
      return v === undefined ? null : v;
    }
  }
  return null;
}

function callWhitelistedFunction(name: string, args: EvalValue[]): EvalValue {
  const fn = name.toUpperCase();
  switch (fn) {
    case 'IF': {
      if (args.length < 2) throw new Error('Funkcja IF wymaga 2 lub 3 argumentów.');
      return toBool(args[0]) ? args[1] : args.length >= 3 ? args[2] : null;
    }
    case 'ABS':
      return Math.abs(toNum(args[0] ?? 0));
    case 'ROUND': {
      const val = toNum(args[0] ?? 0);
      const digits = Math.max(0, Math.min(6, Math.trunc(toNum(args[1] ?? 0))));
      const factor = Math.pow(10, digits);
      return Math.round((val + Number.EPSILON) * factor) / factor;
    }
    case 'MIN': {
      if (args.length === 0) return 0;
      return Math.min(...args.map(toNum));
    }
    case 'MAX': {
      if (args.length === 0) return 0;
      return Math.max(...args.map(toNum));
    }
    case 'COALESCE': {
      for (const a of args) {
        if (a !== null && a !== undefined && a !== '') return a;
      }
      return null;
    }
    case 'CONTAINS': {
      const hay = toStr(args[0] ?? '').toLowerCase();
      const needle = toStr(args[1] ?? '').toLowerCase();
      if (!needle) return true;
      return hay.includes(needle);
    }
    case 'NOT':
      return !toBool(args[0] ?? false);
    default:
      throw new Error(`Nieznana lub niedozwolona funkcja w wyrażeniu: ${fn}`);
  }
}

export const ALLOWED_EXPRESSION_FUNCTIONS = [
  'IF',
  'ABS',
  'ROUND',
  'MIN',
  'MAX',
  'COALESCE',
  'CONTAINS',
  'NOT',
] as const;

class ExpressionParser {
  private tokens: Token[];
  private pos = 0;
  private depth = 0;
  private scope: EvalScope;

  constructor(tokens: Token[], scope: EvalScope) {
    this.tokens = tokens;
    this.scope = scope;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'EOF', value: '' };
  }

  private consume(): Token {
    const t = this.peek();
    this.pos += 1;
    return t;
  }

  parse(): EvalValue {
    const val = this.parseOr();
    if (this.peek().type !== 'EOF') {
      throw new Error(`Nieoczekiwany token w wyrażeniu: "${this.peek().value}"`);
    }
    return val;
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > MAX_AST_DEPTH) {
      throw new Error('Wyrażenie jest zbyt głęboko zagnieżdżone.');
    }
  }

  private leave(): void {
    this.depth -= 1;
  }

  private parseOr(): EvalValue {
    let left = this.parseAnd();
    while (true) {
      const t = this.peek();
      if ((t.type === 'OP' && t.value === '||') || (t.type === 'IDENT' && t.value.toUpperCase() === 'OR')) {
        this.consume();
        const right = this.parseAnd();
        left = toBool(left) || toBool(right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseAnd(): EvalValue {
    let left = this.parseComparison();
    while (true) {
      const t = this.peek();
      if ((t.type === 'OP' && t.value === '&&') || (t.type === 'IDENT' && t.value.toUpperCase() === 'AND')) {
        this.consume();
        const right = this.parseComparison();
        left = toBool(left) && toBool(right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseComparison(): EvalValue {
    let left = this.parseAddSub();
    while (this.peek().type === 'OP' && ['>', '>=', '<', '<=', '==', '!='].includes(this.peek().value)) {
      const op = this.consume().value;
      const right = this.parseAddSub();
      if (op === '==' || op === '!=') {
        const bothNum =
          typeof left === 'number' && typeof right === 'number';
        const eq = bothNum
          ? Math.abs(toNum(left) - toNum(right)) <= 1e-9
          : String(left ?? '').trim().toLowerCase() === String(right ?? '').trim().toLowerCase();
        left = op === '==' ? eq : !eq;
      } else {
        const l = toNum(left);
        const r = toNum(right);
        if (op === '>') left = l > r;
        else if (op === '>=') left = l >= r;
        else if (op === '<') left = l < r;
        else if (op === '<=') left = l <= r;
      }
    }
    return left;
  }

  private parseAddSub(): EvalValue {
    let left = this.parseMulDiv();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      if (op === '+') {
        if (typeof left === 'string' || typeof right === 'string') {
          left = `${toStr(left)}${toStr(right)}`;
        } else {
          left = Math.round((toNum(left) + toNum(right) + Number.EPSILON) * 10000) / 10000;
        }
      } else {
        left = Math.round((toNum(left) - toNum(right) + Number.EPSILON) * 10000) / 10000;
      }
    }
    return left;
  }

  private parseMulDiv(): EvalValue {
    let left = this.parseUnary();
    while (this.peek().type === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '*') {
        left = Math.round((toNum(left) * toNum(right) + Number.EPSILON) * 10000) / 10000;
      } else {
        const divisor = toNum(right);
        if (Math.abs(divisor) < 1e-12) {
          left = 0;
        } else {
          left = Math.round(((toNum(left) / divisor) + Number.EPSILON) * 10000) / 10000;
        }
      }
    }
    return left;
  }

  private parseUnary(): EvalValue {
    const t = this.peek();
    if (t.type === 'OP' && t.value === '-') {
      this.consume();
      return -toNum(this.parseUnary());
    }
    if (t.type === 'OP' && t.value === '+') {
      this.consume();
      return toNum(this.parseUnary());
    }
    if (
      (t.type === 'OP' && t.value === '!') ||
      (t.type === 'IDENT' && t.value.toUpperCase() === 'NOT' && this.tokens[this.pos + 1]?.type !== 'LPAREN')
    ) {
      this.consume();
      return !toBool(this.parseUnary());
    }
    return this.parsePrimary();
  }

  private parsePrimary(): EvalValue {
    this.enter();
    try {
      const t = this.peek();
      if (t.type === 'NUMBER') {
        this.consume();
        return Number(t.value);
      }
      if (t.type === 'STRING') {
        this.consume();
        return t.value;
      }
      if (t.type === 'LPAREN') {
        this.consume();
        const val = this.parseOr();
        if (this.peek().type !== 'RPAREN') {
          throw new Error('Brak zamykającego nawiasu ")".');
        }
        this.consume();
        return val;
      }
      if (t.type === 'IDENT') {
        this.consume();
        const upper = t.value.toUpperCase();
        if (this.peek().type === 'LPAREN') {
          this.consume();
          const args: EvalValue[] = [];
          if (this.peek().type !== 'RPAREN') {
            args.push(this.parseOr());
            while (this.peek().type === 'COMMA') {
              this.consume();
              args.push(this.parseOr());
            }
          }
          if (this.peek().type !== 'RPAREN') {
            throw new Error(`Brak zamykającego nawiasu ")" po argumentach funkcji ${upper}.`);
          }
          this.consume();
          return callWhitelistedFunction(upper, args);
        }
        if (upper === 'TRUE') return true;
        if (upper === 'FALSE') return false;
        if (upper === 'NULL') return null;
        return resolveScopeIdentifier(this.scope, t.value);
      }
      throw new Error(`Nieoczekiwany element w wyrażeniu: "${t.value || t.type}"`);
    } finally {
      this.leave();
    }
  }
}

/**
 * Ewaluuje wyrażenie matematyczno-logiczne na ograniczonym słowniku `scope`.
 * Nigdy nie rzuca nieobsłużonego kodu JS — tylko bezpieczne błędy walidacji.
 */
export function evaluateSafeExpression(expression: string, scope: EvalScope): EvalValue {
  const trimmed = String(expression || '').trim();
  if (!trimmed) return null;
  const tokens = tokenize(trimmed);
  const parser = new ExpressionParser(tokens, scope);
  return parser.parse();
}

/**
 * Sprawdza poprawność składniową i bezpieczeństwo wyrażenia na pustym scope.
 */
export function validateSafeExpression(expression: string): { ok: true } | { ok: false; error: string } {
  try {
    const trimmed = String(expression || '').trim();
    if (!trimmed) return { ok: false, error: 'Wyrażenie nie może być puste.' };
    const tokens = tokenize(trimmed);
    const parser = new ExpressionParser(tokens, {
      fvNet: 100,
      wzNet: 90,
      diff: 10,
      quantity: 2,
      unitPrice: 50,
    });
    parser.parse();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Nieprawidłowe wyrażenie.',
    };
  }
}
