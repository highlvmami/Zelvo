import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFilterList, shouldBlock, siteOf } from '../src/shared/filters.ts';
import { buildGoogleUrl, favoriteCss, onlySite, refilterGoogle, resultHost, searchAgain, siteOfSearch } from '../src/shared/search.ts';

const LIST = `[Adblock Plus 2.0]
! comment
||ads.example.com^
||tracker.net^$third-party
||cdn.example.org^$script,domain=foo.com
@@||good.ads.example.com^
example.com##.banner
||weird.com^$~third-party
`;

test('parses domain rules and skips unsupported ones', () => {
  const f = parseFilterList(LIST);
  assert.ok(f.block.has('ads.example.com'));
  assert.ok(f.blockThirdParty.has('tracker.net'));
  assert.ok(!f.block.has('cdn.example.org'));
  assert.ok(!f.block.has('weird.com'));
  assert.ok(f.allow.has('good.ads.example.com'));
});

test('matching', () => {
  const f = parseFilterList(LIST);
  assert.equal(shouldBlock(f, 'x.ads.example.com', 'news.com'), true);
  assert.equal(shouldBlock(f, 'good.ads.example.com', 'news.com'), false);
  assert.equal(shouldBlock(f, 'tracker.net', 'news.com'), true);
  assert.equal(shouldBlock(f, 'api.tracker.net', 'www.tracker.net'), false);
  assert.equal(shouldBlock(f, 'example.com', 'news.com'), false);
});

test('siteOf', () => {
  assert.equal(siteOf('www.bbc.co.uk'), 'bbc.co.uk');
  assert.equal(siteOf('a.b.example.com'), 'example.com');
  assert.equal(siteOf('hurriyet.com.tr'), 'hurriyet.com.tr');
});

test('changing a filter searches again without the old one', () => {
  const f = { mode: 'none' as const, lessonSites: ['a.com', 'b.com'], workSites: ['c.com', 'd.com'], codeSites: [], custom: {}, blacklist: [], filetype: 'any', time: 'any' as const };
  const q = (u: string | null) => new URL(u!).searchParams.get('q');
  const school = buildGoogleUrl('kedi', { ...f, mode: 'lesson' });
  assert.equal(q(searchAgain('https://www.google.com/search?q=kedi&sei=x', { ...f, mode: 'lesson' }, ['search.mode'])), 'kedi (site:a.com OR site:b.com)');
  assert.equal(q(searchAgain(school, { ...f, mode: 'work' }, ['search.mode'])), 'kedi (site:c.com OR site:d.com)');
  assert.equal(q(searchAgain(school, f, ['search.mode'])), 'kedi');
  assert.equal(searchAgain(school, { ...f, mode: 'lesson' }, ['search.mode']), null);
  assert.equal(searchAgain('https://ornek.com/search?q=kedi', { ...f, mode: 'lesson' }, ['search.mode']), null);
  // File type: replaced, taken off, and left alone when the user typed it and changed something else.
  assert.equal(q(searchAgain('https://www.google.com/search?q=kedi+filetype:pdf', { ...f, filetype: 'docx' }, ['search.filetype'])), 'kedi filetype:docx');
  assert.equal(q(searchAgain('https://www.google.com/search?q=kedi+filetype:pdf', f, ['search.filetype'])), 'kedi');
  assert.equal(q(searchAgain('https://www.google.com/search?q=kedi+filetype:pdf', { ...f, mode: 'lesson' }, ['search.mode'])), 'kedi filetype:pdf (site:a.com OR site:b.com)');
  const week = 'https://www.google.com/search?q=kedi&tbs=qdr:w';
  assert.equal(new URL(searchAgain(week, f, ['search.time'])!).searchParams.has('tbs'), false);
  assert.equal(new URL(searchAgain(week, { ...f, mode: 'lesson' }, ['search.mode'])!).searchParams.get('tbs'), 'qdr:w');
  // Scholar and shopping, there and back.
  const scholar = searchAgain(week, { ...f, mode: 'academic' }, ['search.mode'])!;
  assert.match(scholar, /^https:\/\/scholar\.google\.com\/scholar\?q=kedi$/);
  assert.match(searchAgain(scholar, f, ['search.mode'])!, /^https:\/\/www\.google\.com\/search\?q=kedi$/);
  assert.match(searchAgain('https://www.google.com/search?q=kedi&udm=28', f, ['search.mode'])!, /\?q=kedi$/);
});

test('filters of another mode do not pile up on reload', () => {
  const f = { lessonSites: ['a.com', 'b.com'], workSites: ['c.com', 'd.com'] };
  const school = buildGoogleUrl('kedi', { ...f, mode: 'lesson' });
  assert.equal(new URL(refilterGoogle(school, { ...f, mode: 'work' })!).searchParams.get('q'), 'kedi (site:c.com OR site:d.com)');
  assert.equal(new URL(refilterGoogle(school, { ...f, mode: 'none' })!).searchParams.get('q'), 'kedi');
  assert.equal(refilterGoogle(school, { ...f, mode: 'lesson' }), null);
  assert.equal(refilterGoogle('https://www.google.com/search?q=kedi+site:a.com', { ...f, mode: 'none' }), null);
});

test('one site only, and back', () => {
  const f = { mode: 'lesson' as const, lessonSites: ['a.com', 'b.com'], blacklist: ['c.com'], filetype: 'pdf' };
  const q = (u: string | null) => new URL(u!).searchParams.get('q');
  const page = buildGoogleUrl('kedi', f);
  const one = onlySite(page, 'a.com', f)!;
  assert.equal(q(one), 'kedi filetype:pdf -site:c.com site:a.com');
  assert.equal(siteOfSearch(one), 'a.com');
  assert.equal(siteOfSearch(page), '');
  // The filters neither come back twice nor bring the other sites back.
  assert.equal(refilterGoogle(one, f), null);
  assert.equal(q(refilterGoogle(onlySite(one, '', f)!, f)), 'kedi filetype:pdf -site:c.com (site:a.com OR site:b.com)');
  assert.equal(q(onlySite(one, 'c.com', f)), 'kedi filetype:pdf site:c.com');
});

test('site of a result', () => {
  const page = 'https://www.google.com/search?q=kedi';
  assert.equal(resultHost(page, 'https://www.ornek.com/a'), 'ornek.com');
  assert.equal(resultHost(page, 'https://www.google.com/url?sa=t&url=https%3A%2F%2Ftr.ornek.com%2F'), 'tr.ornek.com');
  assert.equal(resultHost(page, 'https://maps.google.com/x'), '');
  assert.equal(resultHost(page, 'javascript:void 0'), '');
  assert.equal(resultHost('https://ornek.com/', 'https://a.com/'), '');
  assert.equal(favoriteCss([], '#000000'), '');
  assert.match(favoriteCss(['a.com'], '#123456'), /\[href\*="\.a\.com\/"\]/);
});
