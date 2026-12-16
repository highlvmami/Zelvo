import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffLines } from '../src/shared/watchdiff.ts';

test('finds added and removed lines', () => {
  assert.deepEqual(diffLines('a\nfiyat 10\nb', 'a\nfiyat 12\nb'), { added: ['fiyat 12'], removed: ['fiyat 10'] });
});

test('ignores reordering and blank space', () => {
  assert.deepEqual(diffLines('a\n\nb', '  b \na'), { added: [], removed: [] });
  assert.deepEqual(diffLines('x\nx', 'x'), { added: [], removed: ['x'] });
});
