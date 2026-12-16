import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coerceSetting, mergeSettings, searchSettings, SETTINGS, defaultSettings } from '../src/shared/settings.ts';

test('every setting has labels in both languages and a valid default', () => {
  const keys = new Set<string>();
  for (const s of SETTINGS) {
    assert.ok(s.tr.label && s.en.label, s.key);
    assert.ok(!keys.has(s.key), 'duplicate ' + s.key);
    keys.add(s.key);
    assert.notEqual(coerceSetting(s.key, s.default), undefined, 'default invalid for ' + s.key);
  }
});

test('coercion clamps ranges and rejects wrong types', () => {
  assert.equal(coerceSetting('background.blur', 999), 40);
  assert.equal(coerceSetting('background.blur', -5), 0);
  assert.equal(coerceSetting('appearance.theme', 'neon'), undefined);
  assert.equal(coerceSetting('appearance.accent', 'red'), undefined);
  assert.equal(coerceSetting('privacy.saveHistory', 'yes'), undefined);
  assert.equal(coerceSetting('nope.key', true), undefined);
});

test('merge ignores unknown and invalid stored values', () => {
  const m = mergeSettings({ 'appearance.theme': 'dark', 'x.y': 1, 'background.dim': 'abc' });
  assert.equal(m['appearance.theme'], 'dark');
  assert.equal(m['background.dim'], defaultSettings()['background.dim']);
  assert.ok(!('x.y' in m));
});

test('search finds settings in Turkish and English', () => {
  assert.ok(searchSettings('bulanık', 'tr').some(s => s.key === 'background.blur'));
  assert.ok(searchSettings('blur', 'en').some(s => s.key === 'background.blur'));
  assert.ok(searchSettings('arka plan', 'tr').length >= 5);
  assert.equal(searchSettings('zzzqqq', 'tr').length, 0);
});
