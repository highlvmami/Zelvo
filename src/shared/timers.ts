// M7: countdown timers, daily alarms and a pomodoro cycle.
export interface Timer {
  id: string;
  kind: 'timer' | 'alarm' | 'pomodoro';
  label: string;
  /** Next time it rings; 0 when stopped. */
  at: number;
  minutes?: number;
  /** "HH:MM" for alarms. */
  time?: string;
  /** Pomodoro: finished work rounds, and whether the current period is a break. */
  rounds?: number;
  onBreak?: boolean;
}

export const POMODORO = { work: 25, short: 5, long: 15, every: 4 };

export function nextAlarm(time: string, now: number): number {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!m) return 0;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** The state after a timer rings: timers stop, alarms move to tomorrow, pomodoro changes period. */
export function afterRing(t: Timer, now: number): Timer {
  if (t.kind === 'alarm') return { ...t, at: nextAlarm(t.time ?? '', now) };
  if (t.kind === 'timer') return { ...t, at: 0 };
  if (t.onBreak) return { ...t, onBreak: false, at: now + POMODORO.work * 60_000 };
  const rounds = (t.rounds ?? 0) + 1;
  return { ...t, rounds, onBreak: true, at: now + (rounds % POMODORO.every ? POMODORO.short : POMODORO.long) * 60_000 };
}
