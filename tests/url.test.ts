import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveInput } from '../src/shared/url.ts';

test('plain words become a Google search', () => {
  const r = resolveInput('electron tutorial');
  assert.equal(r.kind, 'search');
  assert.equal(r.url, 'https://www.google.com/search?q=electron%20tutorial');
});

test('domains become https URLs', () => {
  assert.deepEqual(resolveInput('github.com'), { kind: 'url', url: 'https://github.com/' });
  assert.equal(resolveInput('sub.example.co.uk/path?x=1').url, 'https://sub.example.co.uk/path?x=1');
  assert.equal(resolveInput('türkiye.gov.tr').kind, 'url');
});

test('full URLs are kept', () => {
  assert.equal(resolveInput('http://example.com/a').url, 'http://example.com/a');
  assert.equal(resolveInput('zelvo://settings/').url, 'zelvo://settings/');
});

test('localhost and IPs use http', () => {
  assert.equal(resolveInput('localhost:3000').url, 'http://localhost:3000');
  assert.equal(resolveInput('192.168.1.1').url, 'http://192.168.1.1');
});

test('dangerous schemes are searched, not opened', () => {
  assert.equal(resolveInput('javascript:alert(1)').kind, 'search');
});

test('single words without a TLD are searched', () => {
  assert.equal(resolveInput('hello').kind, 'search');
  assert.equal(resolveInput('v1.2').kind, 'search');
});

test('windows paths open as file URLs', () => {
  assert.equal(resolveInput('C:\\Users\\a.pdf').url, 'file:///C:/Users/a.pdf');
});

test('empty input opens the new tab page', () => {
  assert.equal(resolveInput('  ').url, 'zelvo://newtab/');
});
