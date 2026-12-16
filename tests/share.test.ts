import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openData, pairCode, safeFileName, sealData } from '../src/shared/share.ts';

test('sync data needs the right code and drops unsafe bookmarks', () => {
  const code = pairCode();
  assert.match(code, /^\w{4}-\w{4}-\w{4}$/);
  const blob = sealData({ bookmarks: [{ url: 'https://a.test/', title: 'a', folder: '' }, { url: 'javascript:1', title: 'x', folder: '' }], notes: [] }, code);
  assert.ok(!blob.includes('a.test'));
  assert.deepEqual(openData(blob, code.toLowerCase().replace(/-/g, '')).bookmarks.map(b => b.url), ['https://a.test/']);
  assert.throws(() => openData(blob, pairCode()));
});

test('received file names stay inside their folder', () => {
  assert.equal(safeFileName('..\\..\\evil.exe'), 'evil.exe');
  assert.equal(safeFileName('../..'), 'dosya');
  assert.equal(safeFileName('a:b?.txt. '), 'a_b_.txt');
  assert.equal(safeFileName('CON.txt'), '_CON.txt');
  assert.equal(safeFileName('foto\u202egpj.exe'), 'foto_gpj.exe');
});
