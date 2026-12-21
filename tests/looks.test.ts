import test from 'node:test';
import assert from 'node:assert/strict';
import { isNight, minutesOf, paletteFrom, parseMap, safeCss, wantedLook, pickLook } from '../src/shared/looks.ts';
import { currentPage, dropCard, pagePatch, parsePages, parseSizes } from '../src/shared/newtab.ts';

test('theme schedule: times and night across midnight', () => {
  assert.equal(minutesOf('07:30', 0), 450);
  assert.equal(minutesOf('25:00', 9), 9);
  assert.equal(minutesOf('', 420), 420);
  assert.equal(isNight(23 * 60, 420, 1140), true);
  assert.equal(isNight(3 * 60, 420, 1140), true);
  assert.equal(isNight(12 * 60, 420, 1140), false);
  // Night from 06:00 to 18:00 (unusual, but the order must not matter).
  assert.equal(isNight(12 * 60, 1080, 360), true);
});

test('theme rules: a workspace wins over the schedule', () => {
  const s = { 'theme.schedule': true, 'theme.day': 'd', 'theme.night': 'n', 'theme.dayFrom': '07:00', 'theme.nightFrom': '19:00', 'theme.spaces': '{"Okul":"o"}' };
  assert.equal(wantedLook(s, 'Okul', 600), 'o');
  assert.equal(wantedLook(s, '', 600), 'd');
  assert.equal(wantedLook(s, '', 1200), 'n');
  assert.equal(wantedLook({ ...s, 'theme.schedule': false }, '', 1200), '');
  assert.deepEqual(parseMap('[1]'), {});
  assert.deepEqual(parseMap('bad'), {});
  assert.deepEqual(Object.keys(pickLook({ 'appearance.accent': '#fff', 'tabs.layout': 'vertical' })), ['appearance.accent']);
});

test('own CSS cannot load anything from the internet', () => {
  const out = safeCss('@import "https://x.y/a.css"; .a { background: url(https://x.y/p.png); } .b { background: URL( "//x.y/p" ) } .c { color: red }');
  assert.ok(!/https?:|\/\/x\.y|@import/i.test(out), out);
  assert.match(out, /color: red/);
  assert.match(safeCss('.a{background:url(data:image/png;base64,AA)}'), /data:image/);
  assert.ok(!/url\(/i.test(safeCss('.a{background:u\\72l(https://x.y)}')));
});

test('colours from a picture: blue picture gives a blue accent, dark or light by brightness', () => {
  const px = (r: number, g: number, b: number) => new Array(64).fill(0).flatMap(() => [r, g, b, 255]);
  const dark = paletteFrom(px(20, 40, 120));
  assert.equal(dark.dark, true);
  const [r, , b] = [1, 3, 5].map(i => parseInt(dark.accent.slice(i, i + 2), 16));
  assert.ok(b > r, dark.accent);
  assert.equal(paletteFrom(px(240, 235, 200)).dark, false);
  assert.match(paletteFrom(px(128, 128, 128)).accent, /^#[0-9a-f]{6}$/);
});

test('card sizes and new tab pages are checked', () => {
  assert.deepEqual(parseSizes('{"todo":[9,5000],"x":[1,1],"closed":[2,0]}'), { todo: [3, 700], closed: [2, 0] });
  assert.deepEqual(parseSizes('nope'), {});
  assert.deepEqual(dropCard(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(dropCard(['a', 'b'], 'x', 'a'), ['a', 'b']);
  const pages = parsePages('[{"id":"ok1","name":"Okul","cards":"todo|x"},{"id":"BAD!","name":"x"},{"id":"ok1","name":"twice"}]');
  assert.deepEqual(pages.map(p => [p.id, p.cards]), [['ok1', 'todo']]);
  const s = { 'newtab.cards': 'frequent', 'newtab.cardSizes': '{}', 'newtab.pages': JSON.stringify(pages), 'newtab.page': 'ok1' };
  assert.equal(currentPage(s).name, 'Okul');
  assert.equal(currentPage({ ...s, 'newtab.page': 'gone' }).cards, 'frequent');
  const patch = pagePatch(s, { cards: ['closed'] });
  assert.equal(parsePages(patch['newtab.pages'])[0].cards, 'closed');
  assert.deepEqual(pagePatch({ ...s, 'newtab.page': '' }, { cards: ['todo'] })['newtab.cards'], 'todo');
});

test('badges are earned at their counts', async () => {
  const { earned, BADGES } = await import('../src/shared/badges.ts');
  const zero = { pages: 0, searches: 0, blocked: 0, days: 0, notes: 0, bookmarks: 0, downloads: 0, todos: 0, themes: 0 };
  assert.deepEqual(earned(zero), []);
  assert.deepEqual(earned({ ...zero, pages: 100, days: 7 }), ['walk', 'week']);
  assert.equal(new Set(BADGES.map(b => b.id)).size, BADGES.length);
});
