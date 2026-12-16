import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, convert, quickAnswer } from '../src/shared/calc.ts';

test('arithmetic', () => {
  assert.equal(evaluate('2+3*4'), 14);
  assert.equal(evaluate('(2+3)*4'), 20);
  assert.equal(evaluate('2^10'), 1024);
  assert.equal(evaluate('5!'), 120);
  assert.equal(evaluate('-3+1'), -2);
  assert.ok(Math.abs((evaluate('sqrt(16)') ?? 0) - 4) < 1e-9);
  assert.equal(evaluate('hello'), null);
  assert.equal(evaluate('1+'), null);
});

test('unit conversion', () => {
  const km = convert('5 km to m');
  assert.ok(km && km.value === 5000);
  const c = convert('100 c to f');
  assert.ok(c && Math.abs(c.value - 212) < 1e-9);
  assert.equal(convert('5 km to kg'), null);
});

test('quick answers only for real math', () => {
  assert.ok(quickAnswer('12*12')?.includes('144'));
  assert.equal(quickAnswer('42'), null);
  assert.equal(quickAnswer('kedi resimleri'), null);
  assert.equal(quickAnswer('google.com'), null);
});
