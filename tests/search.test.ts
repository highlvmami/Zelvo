import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGoogleUrl, splitList, saveSet, parseSets, removeSet } from '../src/shared/search.ts';
import { refilterGoogle } from '../src/shared/search.ts';

test('plain search', () => {
  assert.equal(new URL(buildGoogleUrl('merhaba dünya', {})).searchParams.get('q'), 'merhaba dünya');
});

test('filters', () => {
  const u = new URL(buildGoogleUrl('react hooks', { mode: 'code', codeSites: ['github.com', 'stackoverflow.com'], time: 'w', filetype: 'pdf', blacklist: ['spam.com'] }));
  const q = u.searchParams.get('q') ?? '';
  assert.ok(q.includes('site:github.com OR site:stackoverflow.com'));
  assert.ok(q.includes('filetype:pdf'));
  assert.ok(q.includes('-site:spam.com'));
  assert.equal(u.searchParams.get('tbs'), 'qdr:w');
  const s = new URL(buildGoogleUrl('ayakkabı', { mode: 'shopping' }));
  assert.equal(s.searchParams.get('tbm'), 'shop');
});

test('splitList cleans input', () => {
  assert.deepEqual(splitList('https://www.Example.com/path, foo.org  bar'), ['www.example.com', 'foo.org', 'bar']);
});

test('language, country and date range', () => {
  const u = new URL(buildGoogleUrl('x', { lang: 'tr', country: 'TR', time: 'w', dateFrom: '2024-01-05', dateTo: '2024-12-31' }));
  assert.equal(u.searchParams.get('lr'), 'lang_tr');
  assert.equal(u.searchParams.get('cr'), 'countryTR');
  assert.equal(u.searchParams.get('tbs'), 'cdr:1,cd_min:1/5/2024,cd_max:12/31/2024');
});

test('academic mode goes to Google Scholar with years', () => {
  const u = new URL(buildGoogleUrl('x', { mode: 'academic', dateFrom: '2020-03-01' }));
  assert.equal(u.hostname, 'scholar.google.com');
  assert.equal(u.searchParams.get('as_ylo'), '2020');
});

test('filter sets are saved, replaced and removed', () => {
  let j = saveSet('[]', 'ödev', { 'search.mode': 'lesson' });
  j = saveSet(j, 'ödev', { 'search.mode': 'code' });
  assert.equal(parseSets(j).length, 1);
  assert.equal(parseSets(j)[0].values['search.mode'], 'code');
  assert.equal(parseSets(removeSet(j, 'ödev')).length, 0);
  assert.equal(parseSets('bozuk').length, 0);
});

test('refilterGoogle: adds the active operators to a search typed on Google', () => {
  const f = { mode: 'work' as const, workSites: ['linkedin.com', 'indeed.com'], lessonSites: [], codeSites: [], blacklist: ['pinterest.com'] };
  const out = refilterGoogle('https://www.google.com/search?q=staj+ilanlari', f)!;
  const q = new URL(out).searchParams.get('q')!;
  assert.ok(q.includes('site:linkedin.com') && q.includes('-site:pinterest.com'));
  assert.equal(refilterGoogle(out, f), null); // already filtered: no loop
  assert.equal(refilterGoogle('https://www.google.com/search?q=kedi&tbm=isch', f), null);
  assert.equal(refilterGoogle('https://example.com/search?q=kedi', f), null);
  assert.equal(refilterGoogle('https://www.google.com/search?q=kedi', { mode: 'none', blacklist: [], lessonSites: [], codeSites: [] }), null);
});
