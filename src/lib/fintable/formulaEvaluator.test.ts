import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFormulaExpression,
  evaluateRuleAgainstDocument,
  materializeVirtualLineFields,
  normalizeFormulaExpression,
} from './formulaEvaluator';
import { verifyDocumentMath } from './mathEngine';
import { synthesizeContractorTemplate } from './templateSynthesizer';
import type { ExtractedFinancialDocument } from './types';

const SAMPLE_DOC: ExtractedFinancialDocument = {
  documentType: 'FAKTURA_VAT',
  documentNumber: 'FV/2026/038-ROUND',
  issueDate: '2026-12-10',
  currency: 'PLN',
  seller: { name: 'DOSTAWCA DETAL Sp. z o.o.', nip: '5213004050', address: 'Warszawa' },
  buyer: { name: 'PESAM Sp. z o.o.', nip: '8720004013', address: 'Dębica' },
  mathMode: 'NETTO_DRIVEN',
  vatAggregationMode: 'PER_LINE',
  rawHeaders: ['Lp', 'Nazwa', 'Ilość', 'Jm', 'Cena netto', 'Wart. netto', 'VAT', 'Kwota VAT', 'Wart. brutto'],
  lineItems: [
    {
      lineNo: 1,
      productName: 'Produkt 1',
      quantity: 76,
      unit: 'szt',
      vatRateLabel: '23%',
      vatRateDecimal: 0.23,
      unitNetPrice: 0.31,
      netValue: 23.56,
      vatValue: 5.32,
      grossValue: 28.88,
    },
    {
      lineNo: 2,
      productName: 'Produkt 2',
      quantity: 500,
      unit: 'szt',
      vatRateLabel: '23%',
      vatRateDecimal: 0.23,
      unitNetPrice: 0.31,
      netValue: 155.0,
      vatValue: 35.0,
      grossValue: 190.0,
    },
  ],
  summary: {
    totalNet: 178.56,
    totalVat: 40.32,
    totalGross: 218.88,
    vatBuckets: [{ vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 178.56, vatTotal: 40.32, grossTotal: 218.88 }],
  },
};

test('evaluateFormulaExpression computes line formulas accurately with big.js', () => {
  const net = evaluateFormulaExpression('quantity * unitNetPrice', {
    doc: SAMPLE_DOC,
    line: SAMPLE_DOC.lineItems[0],
  });
  assert.equal(net?.toFixed(2), '23.56');

  const discounted = evaluateFormulaExpression('round2(quantity * unitNetPrice * (1 - discountPercent / 100))', {
    doc: SAMPLE_DOC,
    line: { ...SAMPLE_DOC.lineItems[1], discountPercent: 10 },
  });
  assert.equal(discounted?.toFixed(2), '139.50');
});

test('evaluateFormulaExpression handles SUM(lineItems[].*) and summary formulas', () => {
  const sumNet = evaluateFormulaExpression('sum(lineItems[].netValue)', { doc: SAMPLE_DOC });
  assert.equal(sumNet?.toFixed(2), '178.56');

  const totalGross = evaluateFormulaExpression('round2(summary.totalNet + summary.totalVat)', { doc: SAMPLE_DOC });
  assert.equal(totalGross?.toFixed(2), '218.88');
});

test('evaluateRuleAgainstDocument compares AI formula against invoice rows & rounding tolerance', () => {
  const netRule = evaluateRuleAgainstDocument('lineItems[].netValue', 'quantity * unitNetPrice', SAMPLE_DOC);
  assert.ok(netRule);
  assert.equal(netRule.evaluatedValue, 23.56);
  assert.equal(netRule.actualValue, 23.56);
  assert.equal(netRule.matchesAllRowsWithinTolerance, true);
  assert.equal(netRule.maxDeltaAcrossRows, 0);

  const vatStrict = evaluateRuleAgainstDocument('lineItems[].vatValue', 'netValue * vatRateDecimal', SAMPLE_DOC, 0);
  assert.ok(vatStrict);
  assert.equal(vatStrict.matchesAllRowsWithinTolerance, false);
  assert.equal(vatStrict.maxDeltaAcrossRows, 0.65);

  const vatWithTolerance = evaluateRuleAgainstDocument('lineItems[].vatValue', 'netValue * vatRateDecimal', SAMPLE_DOC, 0.005);
  assert.ok(vatWithTolerance);
  assert.equal(vatWithTolerance.matchesAllRowsWithinTolerance, true);
});

test('normalizeFormulaExpression strips prefixes and whitespace for semantic formula diffing', () => {
  assert.equal(
    normalizeFormulaExpression('SUM(lineItems[].netValue)'),
    normalizeFormulaExpression('sum(netValue)')
  );
});

test('evaluateRuleAgainstDocument returns full per-row breakdown and derives missing unitGrossPrice from peer rule instead of 0', () => {
  const peerRules = [
    {
      targetField: 'lineItems[].unitGrossPrice',
      expression: 'round2(unitNetPrice * (1 + vatRateDecimal))',
      verbalExplanation: 'Zaokrąglona cena jednostkowa brutto',
    },
    {
      targetField: 'lineItems[].grossValue',
      expression: 'round2(quantity * unitGrossPrice)',
      verbalExplanation: 'Wartość brutto = ilość × cena jednostkowa brutto',
    },
  ];

  // Without peer rule, missing unitGrossPrice must NOT silently coerce to 0.00
  const noPeer = evaluateRuleAgainstDocument(
    'lineItems[].grossValue',
    'round2(quantity * unitGrossPrice)',
    SAMPLE_DOC
  );
  assert.equal(noPeer, null);

  // With peer rule, unitGrossPrice = round2(0.31 * 1.23) = 0.38 -> 76 * 0.38 = 28.88 and 500 * 0.38 = 190.00!
  const withPeer = evaluateRuleAgainstDocument(
    'lineItems[].grossValue',
    'round2(quantity * unitGrossPrice)',
    SAMPLE_DOC,
    0,
    peerRules
  );
  assert.ok(withPeer);
  assert.equal(withPeer.matchesAllRowsWithinTolerance, true);
  assert.equal(withPeer.maxDeltaAcrossRows, 0);
  assert.equal(withPeer.rowBreakdown.length, 2);
  assert.equal(withPeer.rowBreakdown[0].evaluatedValue, 28.88);
  assert.equal(withPeer.rowBreakdown[0].actualValue, 28.88);
  assert.equal(withPeer.rowBreakdown[1].evaluatedValue, 190);
  assert.equal(withPeer.rowBreakdown[1].actualValue, 190);
});

test('materializeVirtualLineFields computes virtualValues deterministically after Flash OCR without mutating printed PER_BUCKET fields', () => {
  // Multi-line PER_BUCKET WZ where sum of rounded line VATs (0.24 + 0.24 = 0.48) differs by 1gr from bucket VAT (round2(2.04 * 0.23) = 0.47)
  const perBucketDoc: ExtractedFinancialDocument = {
    documentType: 'WZ',
    documentNumber: 'WZT/999/2026',
    issueDate: '2026-11-10',
    currency: 'PLN',
    seller: { name: 'CMB DĘBICA', nip: '8722410651', address: 'Dębica' },
    buyer: { name: 'PESAM', nip: '8720004013', address: 'Dębica' },
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_BUCKET',
    rawHeaders: ['Lp.', 'Nazwa', 'Ilość', 'j.m.', 'Cena netto', 'VAT', 'Wartość netto'],
    lineItems: [
      {
        lineNo: 1,
        productName: 'Pozycja A',
        quantity: 1,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 1.02,
        netValue: 1.02,
      },
      {
        lineNo: 2,
        productName: 'Pozycja B',
        quantity: 1,
        unit: 'szt',
        vatRateLabel: '23%',
        vatRateDecimal: 0.23,
        unitNetPrice: 1.02,
        netValue: 1.02,
      },
    ],
    summary: {
      totalNet: 2.04,
      totalVat: 0.47,
      totalGross: 2.51,
      vatBuckets: [
        { vatRateLabel: '23%', vatRateDecimal: 0.23, netTotal: 2.04, vatTotal: 0.47, grossTotal: 2.51 },
      ],
    },
  };

  const tpl = synthesizeContractorTemplate(perBucketDoc);
  const materialized = materializeVirtualLineFields(perBucketDoc, tpl);

  // Virtual values are materialized and persisted on each line
  assert.equal(materialized.lineItems[0].virtualValues?.vatValue, 0.23);
  assert.equal(materialized.lineItems[0].virtualValues?.grossValue, 1.25);

  // Printed fields NOT on paper remain undefined so PER_BUCKET math stays 100% consistent
  assert.equal(materialized.lineItems[0].vatValue, undefined);
  assert.equal(materialized.lineItems[0].grossValue, undefined);
  assert.equal(verifyDocumentMath(materialized).isVerified, true);
});

