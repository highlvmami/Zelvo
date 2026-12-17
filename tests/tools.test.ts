import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl } from '../src/shared/cleanurl.ts';
import { diffLines } from '../src/shared/diff.ts';

test('tracking parameters are removed, others kept as they were', () => {
  assert.equal(cleanUrl('https://a.com/p?id=1%202&utm_source=x&fbclid=y#s'), 'https://a.com/p?id=1%202#s');
  assert.equal(cleanUrl('https://a.com/p?utm_medium=x'), 'https://a.com/p');
  const same = 'https://a.com/?q=utm_source';
  assert.equal(cleanUrl(same), same);
  assert.equal(cleanUrl('not a url'), 'not a url');
});

test('line diff', () => {
  assert.deepEqual(diffLines('a\nb\nc', 'a\nx\nc').map(l => l.op + ':' + l.text), ['same:a', 'del:b', 'add:x', 'same:c']);
});

test('2048 row slide merges each tile once', async () => {
  const { slide } = await import('../src/shared/game2048.ts');
  assert.deepEqual(slide([2, 2, 2, 2]), { row: [4, 4, 0, 0], gained: 8 });
  assert.deepEqual(slide([4, 0, 4, 8]), { row: [8, 8, 0, 0], gained: 8 });
});
