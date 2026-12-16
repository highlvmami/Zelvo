import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, toHex, toHsl } from '../src/shared/color.ts';

test('converts between hex, rgb and hsl', () => {
  assert.equal(toHex(parseColor('rgb(255, 0, 128)')!), '#ff0080');
  assert.deepEqual(parseColor('#0f0'), { r: 0, g: 255, b: 0 });
  assert.equal(toHsl(parseColor('#336699')!), 'hsl(210, 50%, 40%)');
  assert.equal(parseColor('rgb(300,0,0)'), null);
});
