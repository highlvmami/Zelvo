import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { deriveKey, hostMatches, open, randomPassword, seal } from '../src/shared/vault.ts';

test('vault round trip; wrong password and tampering fail', () => {
  const salt = randomBytes(16);
  const key = deriveKey('doğru parola', salt);
  const entries = [{ id: '1', site: 'a.test', username: 'u', password: 'çok gizli', note: '' }];
  const s = seal(entries, key, salt);
  assert.deepEqual(open(s, key), entries);
  assert.ok(!JSON.stringify(s).includes('gizli'));
  assert.throws(() => open(s, deriveKey('yanlış', salt)));
  assert.throws(() => open({ ...s, data: Buffer.from('x').toString('base64') }, key));
});

test('entries only match their own site', () => {
  assert.ok(hostMatches('https://www.a.test/login', 'a.test'));
  assert.ok(hostMatches('a.test', 'login.a.test'));
  assert.ok(!hostMatches('a.test', 'eva.test'));
  assert.ok(!hostMatches('login.a.test', 'a.test'));
  assert.ok(!hostMatches('test', 'a.test'));
  assert.equal(randomPassword(24).length, 24);
});
