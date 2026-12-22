import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyFor, proxyServer } from '../src/shared/proxy.ts';
import { composeUrl } from '../src/shared/mailto.ts';
import { parseTotp, totpCode } from '../src/shared/totp.ts';
import { pageRanges } from '../src/shared/pageranges.ts';

test('proxy addresses', () => {
  assert.equal(proxyServer('10.0.0.1:8080'), 'http://10.0.0.1:8080');
  assert.equal(proxyServer('SOCKS5://proxy.example:1080/'), 'socks5://proxy.example:1080');
  for (const bad of ['', 'proxy', 'proxy:0', 'proxy:99999', 'ftp://a:1', 'a:1;b:2']) assert.equal(proxyServer(bad), '');
  assert.deepEqual(proxyFor('system', 'a:1', ''), { mode: 'system' });
  assert.deepEqual(proxyFor('own', 'a:1', 'localhost, *.okul.edu.tr'), { mode: 'fixed_servers', proxyRules: 'http://a:1', proxyBypassRules: 'localhost;*.okul.edu.tr' });
  // A wrong address must not fall back to a direct connection.
  assert.equal(proxyFor('own', 'yanlış', '').proxyRules, 'http://127.0.0.1:9');
});

test('mail links become a compose page', () => {
  const u = new URL(composeUrl('mailto:ali%40ornek.com?subject=Merhaba%20d%C3%BCnya&body=a%0Ab&cc=veli@ornek.com&attach=c:/x', 'gmail'));
  assert.equal(u.origin, 'https://mail.google.com');
  assert.equal(u.searchParams.get('to'), 'ali@ornek.com');
  assert.equal(u.searchParams.get('su'), 'Merhaba dünya');
  assert.equal(u.searchParams.get('body'), 'a\nb');
  assert.equal(u.searchParams.get('cc'), 'veli@ornek.com');
  assert.ok(!u.search.includes('attach'));
  assert.match(composeUrl('mailto:a+b@c.com', 'outlook'), /to=a%2Bb%40c\.com/);
  assert.equal(composeUrl('https://ornek.com', 'gmail'), '');
});

test('two-step codes match the values in RFC 6238', () => {
  const b32 = (s: string) => {
    const bits = [...Buffer.from(s)].map(b => b.toString(2).padStart(8, '0')).join('');
    return (bits.match(/.{1,5}/g) ?? []).map(x => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(x.padEnd(5, '0'), 2)]).join('');
  };
  const key = '12345678901234567890';
  const t = (algorithm: string, secret: string) => parseTotp(`otpauth://totp/x?secret=${b32(secret)}&digits=8&algorithm=${algorithm}`)!;
  assert.equal(totpCode(t('SHA1', key), 59_000).code, '94287082');
  assert.equal(totpCode(t('SHA256', key + '123456789012'), 59_000).code, '46119246');
  assert.equal(totpCode(t('SHA512', (key + key + key + key).slice(0, 64)), 59_000).code, '90693936');
  assert.equal(totpCode(t('SHA1', key), 1111111109_000).code, '07081804');
  assert.equal(totpCode(parseTotp('gezd gnbv gy3t qojq gezd gnbv gy3t qojq')!, 59_000).code, '287082');
  assert.equal(totpCode(t('SHA1', key), 59_000).left, 1);
  for (const bad of ['', '123456', 'otpauth://hotp/x?secret=GEZDGNBVGY3TQOJQ', 'GEZDGNBVGY3TQOJ1']) assert.equal(parseTotp(bad), null);
});

test('page ranges', () => {
  assert.deepEqual(pageRanges('', 3), [0, 1, 2]);
  assert.deepEqual(pageRanges('1-3, 5', 6), [0, 1, 2, 4]);
  assert.deepEqual(pageRanges('4-', 6), [3, 4, 5]);
  assert.deepEqual(pageRanges('-2', 6), [0, 1]);
  assert.deepEqual(pageRanges('3-1', 6), [2, 1, 0]);
  for (const bad of ['0', '7', 'a', '1-9', '-', ',', '1-2-3']) assert.equal(pageRanges(bad, 6), null);
});
