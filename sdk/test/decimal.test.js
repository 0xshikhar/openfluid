const test = require('node:test');
const assert = require('node:assert/strict');

const { defaultDepositForRate, toDecimalString, addDecimalStrings, multiplyDecimalStrings } = require('../dist/decimal.js');

test('decimal helpers format values consistently', () => {
  assert.equal(toDecimalString('1.25', 4), '1.2500');
  assert.equal(addDecimalStrings('1.2', '3.4', 2), '4.60');
  assert.equal(multiplyDecimalStrings('1.5', '2', 3), '3.000');
  assert.equal(defaultDepositForRate('0.0015'), '21.600000000000000000');
});
