import test from 'node:test';
import assert from 'node:assert/strict';
import { apaName, apaReference } from '../src/shared/cite.ts';
import { toCsv } from '../src/shared/tables.ts';

test('APA names are turned surname first', () => {
  assert.equal(apaName('Ayşe Nur Yılmaz'), 'Yılmaz, A. N.');
  assert.equal(apaName('Platon'), 'Platon');
  assert.equal(apaName('Kaya, M.'), 'Kaya, M.');
});

test('APA reference with and without author and date', () => {
  const p = { url: 'https://ornek.com/yazi', title: 'Bir yazı', site: 'Örnek', authors: ['Ali Veli', 'Can Demir'], date: '2024-03-05T10:00:00Z', accessed: 0 };
  assert.equal(apaReference(p, 'tr'), 'Veli, A., ve Demir, C. (2024, 5 Mart). Bir yazı. Örnek. https://ornek.com/yazi');
  assert.equal(apaReference(p, 'en'), 'Veli, A., & Demir, C. (2024, March 5). Bir yazı. Örnek. https://ornek.com/yazi');
  assert.equal(apaReference({ ...p, authors: [], date: '' }, 'tr'), 'Bir yazı. (t.y.). Örnek. https://ornek.com/yazi');
  assert.equal(apaReference({ ...p, authors: ['Örnek'], date: '2023' }, 'en'), 'Örnek. (2023). Bir yazı. https://ornek.com/yazi');
});

test('CSV cells are quoted and formulas stay text', () => {
  assert.equal(toCsv([['a;b', 'say "x"', '=1+1', '-5,2', '+cmd']], ';'), '"a;b";"say ""x""";\'=1+1;-5,2;\'+cmd\r\n');
});
