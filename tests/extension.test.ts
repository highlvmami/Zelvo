import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchPattern, parseManifest } from '../src/shared/extension.ts';

test('match patterns', () => {
  assert.ok(matchPattern('https://*.wikipedia.org/wiki/*', 'https://tr.wikipedia.org/wiki/Kedi'));
  assert.ok(matchPattern('*://*.a.test/*', 'http://a.test/x'));
  assert.ok(!matchPattern('https://*.a.test/*', 'https://evila.test/'));
  assert.ok(!matchPattern('https://a.test/*', 'http://a.test/'));
  assert.ok(!matchPattern('*://*/*', 'file:///C:/x'));
});

test('manifest rejects unsafe paths and empty sets', () => {
  assert.equal(parseManifest('{"name":"x","matches":["*://*/*"],"js":["../a.js"]}'), null);
  assert.equal(parseManifest('{"name":"x","matches":["javascript:1"],"js":["a.js"]}'), null);
  assert.deepEqual(parseManifest('{"name":"x","matches":["*://*/*"],"css":["s/a.css","C:/b.css"]}')?.css, ['s/a.css']);
});
