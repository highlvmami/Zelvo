import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFilterList, shouldBlock, siteOf } from '../src/shared/filters.ts';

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
