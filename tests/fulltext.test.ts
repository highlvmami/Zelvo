import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FullTextIndex, tokenize, snippet } from '../src/shared/fulltext.ts';

const docs = [
  { url: 'https://a.test/elektron', title: 'Electron güvenlik rehberi', text: 'Bağlam yalıtımı ve sandbox kullanımı Electron uygulamalarında şarttır.', ts: 1 },
  { url: 'https://b.test/kek', title: 'Havuçlu kek tarifi', text: 'Un, şeker, yumurta ve rendelenmiş havuç ile nefis bir kek.', ts: 2 },
  { url: 'https://c.test/sandbox', title: 'Chromium sandbox', text: 'The Chromium sandbox isolates renderer processes from the operating system.', ts: 3 },
];

test('tokenize folds Turkish characters', () => {
  assert.deepEqual(tokenize('Şeker ve Çilek'), ['seker', 'cilek']);
});

test('BM25 ranks matching documents', () => {
  const idx = new FullTextIndex(docs);
  const hits = idx.search('sandbox');
  assert.equal(hits.length, 2);
  assert.ok(hits.every(h => h.url !== 'https://b.test/kek'));
  assert.equal(idx.search('havuc kek')[0].url, 'https://b.test/kek');
  assert.equal(idx.search('kek sandbox').length, 0);
  assert.equal(idx.search('rendele')[0]?.url, 'https://b.test/kek', 'prefix match on the last word');
});

test('snippet centres on the match', () => {
  const s = snippet('x'.repeat(300) + ' hedef kelime ' + 'y'.repeat(300), ['hedef']);
  assert.ok(s.includes('hedef') && s.startsWith('…') && s.endsWith('…'));
});
