import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGoogleUrl, splitList } from '../src/shared/search.ts';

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
