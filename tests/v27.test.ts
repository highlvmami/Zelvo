import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { splitWords, withWords, wordsOf } from '../src/shared/searchwords.ts';
import { searchAgain } from '../src/shared/search.ts';
import { ACTION_LABELS } from '../src/shared/actions.ts';

const g = (q: string) => 'https://www.google.com/search?' + new URLSearchParams({ q, tbs: 'qdr:w' });
const q = (u: string | null) => u && new URL(u).searchParams.get('q');

test('word boxes: written into the search and read back', () => {
  const w = { exact: 'yapay zeka', without: 'reklam, -satılık', title: 'rehber' };
  const u = withWords(g('ödev (site:a.com OR site:b.com) -site:c.com'), w)!;
  assert.equal(q(u), 'ödev (site:a.com OR site:b.com) -site:c.com "yapay zeka" intitle:rehber -reklam -satılık');
  assert.equal(new URL(u).searchParams.get('tbs'), 'qdr:w');
  assert.deepEqual(wordsOf(u), { exact: 'yapay zeka', without: 'reklam satılık', title: 'rehber' });
  assert.equal(withWords(u, w), null);
  assert.equal(q(withWords(u, { exact: '', without: '', title: '' })), 'ödev (site:a.com OR site:b.com) -site:c.com');
});

test('word boxes: what the user typed stays, odd input does no harm', () => {
  assert.equal(q(withWords(g('"bir iki" "üç dört" filetype:pdf e-posta 5-3'), { exact: 'bir iki', without: 'x', title: '' })), '"üç dört" filetype:pdf e-posta 5-3 "bir iki" -x');
  assert.equal(q(withWords(g('kedi'), { exact: 'a "b" c', without: '- "" site:x.com', title: '(köpek)' })), 'kedi "a b c" intitle:köpek -sitex.com');
  assert.equal(withWords(g('"kedi" site:a.com'), { exact: '', without: 'köpek', title: '' }), null);
  assert.equal(withWords('https://ornek.com/?q=a', { exact: 'x', without: '', title: '' }), null);
});

test('word boxes survive a change of the filters', () => {
  const f = { mode: 'lesson' as const, lessonSites: ['a.com', 'b.com'], filetype: 'any' };
  const u = searchAgain(g('ödev "yapay zeka" intitle:rehber -reklam'), f, ['search.mode'])!;
  assert.equal(q(u), 'ödev "yapay zeka" intitle:rehber -reklam (site:a.com OR site:b.com)');
  assert.deepEqual(wordsOf(u), { exact: 'yapay zeka', without: 'reklam', title: 'rehber' });
});

test('words to find in a page', () => {
  assert.deepEqual(splitWords(' kedi "yapay zeka"  Kedi köpek '), ['Kedi', 'yapay zeka', 'köpek']);
  assert.deepEqual(splitWords('  "" '), []);
  assert.equal(splitWords('a b c d e f g h i j').length, 8);
});

test('every command of the menu can be found in the command bar', () => {
  const menu = [...fs.readFileSync('src/main/ipc.ts', 'utf8').matchAll(/\b(?:tool|it)\([^\n]*?, '([a-z]+\.[a-zA-Z]+)'/g)].map(m => m[1]);
  const bar = new Set([...fs.readFileSync('src/ui/overlays.ts', 'utf8').matchAll(/\{ id: '([^']+)'/g)].map(m => m[1]));
  assert.ok(menu.length > 50);
  assert.deepEqual(menu.filter(a => !bar.has(a) && !ACTION_LABELS[a]), []);
});
