import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShortcutMap } from '../src/main/shortcuts.ts';

const k = (key: string, m: Partial<{ control: boolean; shift: boolean; alt: boolean }> = {}) =>
  ({ key, control: !!m.control, shift: !!m.shift, alt: !!m.alt, meta: false });

test('maps common browser shortcuts', () => {
  const s = new ShortcutMap();
  assert.equal(s.match(k('t', { control: true })), 'tab.new');
  assert.equal(s.match(k('T', { control: true, shift: true })), 'tab.reopen');
  assert.equal(s.match(k('Tab', { control: true })), 'tab.next');
  assert.equal(s.match(k('ArrowLeft', { alt: true })), 'nav.back');
  assert.equal(s.match(k('F5')), 'nav.reload');
  assert.equal(s.match(k('=', { control: true })), 'zoom.in');
  assert.equal(s.match(k('-', { control: true })), 'zoom.out');
  assert.equal(s.match(k('3', { control: true })), 'tab.index.2');
});

test('ignores plain typing', () => {
  const s = new ShortcutMap();
  assert.equal(s.match(k('a')), undefined);
  assert.equal(s.match(k('Escape')), undefined);
});
