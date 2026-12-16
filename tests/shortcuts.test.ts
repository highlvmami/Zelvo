import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandShortcut, parseShortcuts } from '../src/shared/shortcuts.ts';

const spec = 'yt=https://y.test/r?q=%s w=https://w.test/%s bad=javascript:%s none=https://n.test/';

test('only http shortcuts with %s are kept', () => {
  assert.deepEqual([...parseShortcuts(spec).keys()], ['yt', 'w']);
});

test('expands and encodes the rest of the line', () => {
  assert.equal(expandShortcut('YT kedi & köpek', spec), 'https://y.test/r?q=kedi%20%26%20k%C3%B6pek');
  assert.equal(expandShortcut('yt', spec), null);
  assert.equal(expandShortcut('merhaba dünya', spec), null);
});
