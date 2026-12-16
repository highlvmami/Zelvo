import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strokes } from '../src/shared/actions.ts';
import { normalizeAccelerator } from '../src/main/shortcuts.ts';

test('gesture strokes', () => {
  assert.equal(strokes([{ x: 100, y: 100 }, { x: 60, y: 102 }, { x: 10, y: 98 }]), 'L');
  assert.equal(strokes([{ x: 0, y: 0 }, { x: 5, y: 50 }, { x: 8, y: 120 }, { x: 80, y: 122 }]), 'DR');
  assert.equal(strokes([{ x: 0, y: 0 }, { x: 10, y: 10 }]), '');
  assert.equal(strokes([{ x: 0, y: 0 }, { x: 0, y: -60 }, { x: 2, y: 10 }]), 'UD');
});

test('accelerators normalise', () => {
  assert.equal(normalizeAccelerator('Shift+Ctrl+k'), 'Ctrl+Shift+K');
  assert.equal(normalizeAccelerator('Alt+Ctrl+Left'), 'Ctrl+Alt+Left');
});

test('custom shortcut table replaces defaults', async () => {
  const { ShortcutMap } = await import('../src/main/shortcuts.ts');
  const m = new ShortcutMap({ 'tab.duplicate': ['Ctrl+Shift+Y'] });
  assert.equal(m.match({ key: 'y', control: true, shift: true, alt: false, meta: false }), 'tab.duplicate');
  assert.equal(m.match({ key: 'k', control: true, shift: true, alt: false, meta: false }), undefined);
  m.load({ 'tab.new': ['Ctrl+T'] });
  assert.equal(m.match({ key: 't', control: true, shift: false, alt: false, meta: false }), 'tab.new');
});
