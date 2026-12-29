import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculate, calculateGST, calculatePercentage } from '../src/services/calculatorService.js';

test('arithmetic, precedence and parentheses', () => {
  const cases = {
    '(5000 + 2500) * 1.18': 8850,
    '2 + 3 * 4': 14,
    '10 - 4 - 3': 3,
    '2 ^ 3 ^ 2': 512,
    '-2 ^ 2': -4,
    '2 ^ -1': 0.5,
    '-(3 + 4) * 2': -14,
    '10 % 3': 1,
    '0.1 + 0.2': 0.3,
  };
  for (const [expression, expected] of Object.entries(cases)) {
    assert.equal(calculate(expression).result, expected, expression);
  }
});

test('rejects code and malformed input', () => {
  const bad = [
    'process.exit(1)', 'require("fs")', '2; 3', '2 +', '(2 + 3', '2 3', '1/0', '5 % 0', '',
    '1,000 + 1', '9 ^ 9 ^ 9', '('.repeat(60) + '1' + ')'.repeat(60), '1+'.repeat(150) + '1',
  ];
  for (const expression of bad) {
    assert.throws(() => calculate(expression), { code: 'invalid_expression' }, expression);
  }
});

test('percentage and GST', () => {
  assert.equal(calculatePercentage(25000, 15).result, 3750);
  assert.equal(calculatePercentage(2500, 10).amountAfterDiscount, 2250);
  const gst = calculateGST(5000, 18);
  assert.equal(gst.gstAmount, 900);
  assert.equal(gst.totalAmount, 5900);
});
