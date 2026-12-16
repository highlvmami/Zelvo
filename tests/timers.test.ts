import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterRing, nextAlarm, type Timer } from '../src/shared/timers.ts';

test('alarm rings today or tomorrow', () => {
  const now = new Date(2026, 0, 1, 12, 0).getTime();
  assert.equal(nextAlarm('13:30', now), new Date(2026, 0, 1, 13, 30).getTime());
  assert.equal(nextAlarm('08:00', now), new Date(2026, 0, 2, 8, 0).getTime());
  assert.equal(nextAlarm('25:00', now), 0);
});

test('pomodoro takes a long break every fourth round', () => {
  let t: Timer = { id: 'p', kind: 'pomodoro', label: '', at: 1, rounds: 0, onBreak: false };
  const breaks: number[] = [];
  for (let i = 0; i < 4; i++) {
    t = afterRing(t, 0);
    breaks.push(t.at / 60_000);
    t = afterRing(t, 0);
  }
  assert.deepEqual(breaks, [5, 5, 5, 15]);
});
