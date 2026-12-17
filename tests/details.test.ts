import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textLink } from '../src/shared/textlink.ts';
import { siteOf } from '../src/shared/thirdparty.ts';
import { downloadFolder } from '../src/shared/downloadkind.ts';

test('text link', () => {
  assert.equal(textLink('https://a.com/p#x', ' bir iki-üç '), 'https://a.com/p#:~:text=bir%20iki%2D%C3%BC%C3%A7');
  assert.match(textLink('https://a.com', 'a b c d e f g h i j k'), /text=a%20b%20c%20d%20e,g%20h%20i%20j%20k$/);
});

test('site of a host', () => {
  assert.equal(siteOf('cdn.a.example.com'), 'example.com');
  assert.equal(siteOf('www.meb.gov.tr'), 'meb.gov.tr');
  assert.equal(siteOf('127.0.0.1'), '127.0.0.1');
});

test('download folders', () => {
  assert.equal(downloadFolder('a.PDF', true), 'Belgeler');
  assert.equal(downloadFolder('a.zip', false), 'Archives');
  assert.equal(downloadFolder('a.xyz', true), '');
});
