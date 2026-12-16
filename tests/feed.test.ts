import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../src/shared/feed.ts';

test('reads RSS with CDATA and entities', () => {
  const f = parseFeed('<rss><channel><title>Haber &amp; Ko</title><item><title><![CDATA[A < B]]></title><link>https://a.test/1</link><pubDate>Thu, 01 Jan 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Merhaba&lt;/p&gt;</description></item></channel></rss>')!;
  assert.equal(f.title, 'Haber & Ko');
  assert.deepEqual(f.items[0], { title: 'A < B', link: 'https://a.test/1', date: Date.UTC(2026, 0, 1, 10), summary: 'Merhaba' });
});

test('reads Atom and drops unsafe links', () => {
  const f = parseFeed('<feed><title>X</title><entry><title>t</title><link rel="alternate" href="https://a.test/2"/><updated>2026-01-02T00:00:00Z</updated></entry><entry><title>bad</title><link href="javascript:alert(1)"/></entry></feed>')!;
  assert.equal(f.items[0].link, 'https://a.test/2');
  assert.equal(f.items[1].link, '');
  assert.equal(parseFeed('<html></html>'), null);
});
