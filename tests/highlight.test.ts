import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addHighlight } from '../src/shared/highlight.ts';

test('empty and repeated highlights are not stored', () => {
  const l = addHighlight([], { text: 'elma', n: 1 });
  assert.equal(addHighlight(l, { text: 'elma', n: 1 }).length, 1);
  assert.equal(addHighlight(l, { text: '  ', n: 0 }).length, 1);
  assert.equal(addHighlight(l, { text: 'elma', n: 0 }).length, 2);
});
