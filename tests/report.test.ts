import test from 'node:test';
import assert from 'node:assert/strict';
import { reportUrl } from '../src/shared/report.ts';

test('the problem form carries the versions and nothing else about the computer', () => {
  const u = new URL(reportUrl(true, '2.4.0', '10.0.1', '150.0'));
  assert.equal(u.origin + u.pathname, 'https://github.com/highlvmami/Zelvo/issues/new');
  assert.deepEqual([...u.searchParams.keys()], ['title', 'body']);
  assert.match(u.searchParams.get('body')!, /Zelvo 2\.4\.0, Windows 10\.0\.1, Chromium 150\.0/);
});
