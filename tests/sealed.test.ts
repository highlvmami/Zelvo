import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { isSealed, openJson, sealJson, unwrapKey, wrapKey } from '../src/shared/sealed.ts';

test('sealed file opens only with its key and its name, and shows nothing', () => {
  const key = randomBytes(32);
  const s = sealJson({ not: 'gizli yazı' }, key, 'notes.json');
  assert.ok(isSealed(JSON.parse(JSON.stringify(s))));
  assert.ok(!JSON.stringify(s).includes('gizli'));
  assert.deepEqual(openJson(s, key, 'notes.json'), { not: 'gizli yazı' });
  assert.throws(() => openJson(s, key, 'history.json'));
  assert.throws(() => openJson(s, randomBytes(32), 'notes.json'));
  const bytes = Buffer.from(s.data, 'base64');
  bytes[0] ^= 1;
  assert.throws(() => openJson({ ...s, data: bytes.toString('base64') }, key, 'notes.json'));
});

test('the data key comes back only with the right password', () => {
  const key = randomBytes(32);
  const w = wrapKey(key, 'deneme-1234');
  assert.deepEqual(unwrapKey(w, 'deneme-1234'), key);
  assert.equal(unwrapKey(w, 'deneme-1235'), null);
});

test('ordinary data is not taken for a sealed file', () => {
  for (const v of [null, [], {}, 'x', { entries: [] }]) assert.equal(isSealed(v), false);
});
