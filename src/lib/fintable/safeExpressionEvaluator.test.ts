import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSafeExpression,
  validateSafeExpression,
} from './safeExpressionEvaluator';

test('evaluateSafeExpression handles arithmetic and precedence', () => {
  assert.equal(evaluateSafeExpression('fvNet - wzNet', { fvNet: 1200, wzNet: 950 }), 250);
  assert.equal(evaluateSafeExpression('(fvNet + 100) * 0.1', { fvNet: 900 }), 100);
  assert.equal(evaluateSafeExpression('fvNet / 0', { fvNet: 500 }), 0);
  assert.equal(evaluateSafeExpression('ROUND(fvNet * 1.23, 2)', { fvNet: 100.1 }), 123.12);
});

test('evaluateSafeExpression handles IF, logic, and Polish strings', () => {
  assert.equal(
    evaluateSafeExpression('IF(diff > 500, "DO WYJASNIENIA", "OK")', { diff: 650 }),
    'DO WYJASNIENIA'
  );
  assert.equal(
    evaluateSafeExpression('IF(diff > 500 OR custom_refaktura == true, "TAK", "NIE")', {
      diff: 10,
      custom_refaktura: true,
    }),
    'TAK'
  );
  assert.equal(
    evaluateSafeExpression('CONTAINS(productName, "okulary")', {
      productName: 'OKULARY OCHRONNE BIAŁE',
    }),
    true
  );
  assert.equal(
    evaluateSafeExpression('ABS(-42.5) + MIN(10, 5) + MAX(2, 8)', {}),
    55.5
  );
});

test('evaluateSafeExpression blocks code injection and prototype access', () => {
  assert.equal(validateSafeExpression('constructor.constructor("return process")()').ok, false);
  assert.equal(validateSafeExpression('__proto__').ok, false);
  assert.equal(validateSafeExpression('eval("1+1")').ok, false);
  assert.equal(validateSafeExpression('window.location').ok, false);
  assert.equal(validateSafeExpression('process.env').ok, false);
  assert.equal(validateSafeExpression('unknownFn(1, 2)').ok, false);
});
