import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addStep, cleanStep } from '../src/shared/macro.ts';

test('rejects unknown steps and keeps the recording host', () => {
  assert.equal(cleanStep({ type: 'eval', selector: 'a' }, 'x.test'), null);
  assert.equal(cleanStep({ type: 'click', selector: '' }, 'x.test'), null);
  assert.deepEqual(cleanStep({ type: 'click', selector: '#a', host: 'evil.test', value: 'v' }, 'x.test'), { type: 'click', host: 'x.test', selector: '#a' });
});

test('merges repeated typing into one field', () => {
  let s = addStep([], { type: 'input', host: 'x', selector: '#q', value: 'a' });
  s = addStep(s, { type: 'input', host: 'x', selector: '#q', value: 'ab' });
  s = addStep(s, { type: 'enter', host: 'x', selector: '#q' });
  s = addStep(s, { type: 'input', host: 'x', selector: '#q', value: 'ab' });
  assert.deepEqual(s.map(x => [x.type, x.value]), [['input', 'ab'], ['enter', undefined]]);
});
