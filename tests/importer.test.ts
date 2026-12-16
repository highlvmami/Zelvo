import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBookmarkHtml, toBookmarkHtml } from '../src/shared/bookmarkhtml.ts';

const SAMPLE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>Bookmarks bar</H3>
  <DL><p>
    <DT><A HREF="https://a.test/" ADD_DATE="1">A &amp; B</A>
    <DT><H3>Dev</H3>
    <DL><p>
      <DT><A HREF="https://mdn.test/">MDN</A>
      <DT><A HREF="javascript:alert(1)">bad</A>
    </DL><p>
  </DL><p>
  <DT><A HREF="https://root.test/">Root</A>
</DL><p>`;

test('parses Netscape bookmark files with folders', () => {
  const items = parseBookmarkHtml(SAMPLE);
  assert.deepEqual(items, [
    { url: 'https://a.test/', title: 'A & B', folder: '' },
    { url: 'https://mdn.test/', title: 'MDN', folder: 'Dev' },
    { url: 'https://root.test/', title: 'Root', folder: '' },
  ]);
});

test('export round-trips', () => {
  const items = [{ url: 'https://x.test/?a=1&b=2', title: 'X <1>', folder: 'Work/Docs' }, { url: 'https://y.test/', title: 'Y', folder: '' }];
  const back = parseBookmarkHtml(toBookmarkHtml(items));
  assert.deepEqual(back.sort((a, b) => a.url.localeCompare(b.url)), items.sort((a, b) => a.url.localeCompare(b.url)));
});
