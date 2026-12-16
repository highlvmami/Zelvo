import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardToMarkdown } from '../src/shared/boardexport.ts';

test('exports cards in reading order with links', () => {
  const md = boardToMarkdown('Ders', [
    { text: 'ikinci', url: '', title: '', x: 0, y: 100 },
    { text: 'alıntı', url: 'https://a.test/x', title: 'A [1]', x: 0, y: 0 },
  ]);
  assert.equal(md, '# Ders\n\n## [A \\[1\\]](<https://a.test/x>)\n\nalıntı\n\nikinci\n');
});
