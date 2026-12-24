import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellNumber } from '../src/shared/tables.ts';
import { cleanTags, parseBookmarkHtml, toBookmarkHtml } from '../src/shared/bookmarkhtml.ts';
import { wordsIn } from '../src/shared/words.ts';
import { kindOf } from '../src/shared/downloadkind.ts';

test('table cells: numbers, money and dates', () => {
  const ok: [string, number][] = [['12', 12], ['1.250,50 TL', 1250.5], ['$1,250.50', 1250.5], ['₺1.250', 1250], ['1.250.000', 1250000], ['3,14', 3.14], ['0.250', 0.25], ['%12', 12], ['-5 °C', -5], ['\u22127', -7], ['85 km', 85], ['1 234', 1234], ['05.03.2024', 20240305], ['2024-03-05', 20240305]];
  for (const [s, n] of ok) assert.equal(cellNumber(s), n, s);
  for (const s of ['', 'Ali', 'A4 kağıt 80', '-', '3 elma 5 armut']) assert.ok(Number.isNaN(cellNumber(s)), s);
});

test('bookmark tags survive export and import', () => {
  assert.deepEqual(cleanTags(['#Okul', ' okul ', '', 'yemek  tarifi']), ['Okul', 'yemek tarifi']);
  const items = [{ url: 'https://a.com/?x=1&y=2', title: 'A', folder: '', tags: ['okul', 'a "b"'] }, { url: 'https://b.com/', title: 'B', folder: 'K' }];
  assert.deepEqual(parseBookmarkHtml(toBookmarkHtml(items)).sort((a, b) => a.title.localeCompare(b.title)), items);
});

test('searching own data by words', () => {
  assert.ok(wordsIn('ISPARTA gul', 'Gül bahçesi', 'https://isparta.example/'));
  assert.ok(!wordsIn('ısparta lale', 'Gül bahçesi', 'https://isparta.example/'));
  assert.ok(wordsIn('', 'x'));
});

test('kind of a download', () => {
  assert.equal(kindOf('rapor.PDF'), 3);
  assert.equal(kindOf('bilinmeyen.xyz'), -1);
});
