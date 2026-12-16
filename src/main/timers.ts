import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, Notification, shell } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { afterRing, nextAlarm, POMODORO, type Timer } from '../shared/timers';

class Timers extends EventEmitter {
  private store!: JsonStore<{ list: Timer[] }>;
  onRing: (text: string) => void = () => {};

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'timers.json'), () => ({ list: [] }), 300);
    // Things that came due while Zelvo was closed move on quietly, except one-off timers which are just stopped.
    const now = Date.now();
    this.store.update(d => {
      d.list = d.list.map(t => (t.at && t.at < now ? (t.kind === 'alarm' ? { ...t, at: nextAlarm(t.time ?? '', now) } : { ...t, at: 0, onBreak: false }) : t));
    });
    setInterval(() => this.tick(), 1000).unref();
  }

  list(): Timer[] {
    return this.store.get().list;
  }

  add(kind: string, label: string, value: string): boolean {
    const t: Timer = { id: crypto.randomUUID(), kind: 'timer', label: label.trim().slice(0, 80), at: 0 };
    if (kind === 'alarm') {
      t.kind = 'alarm';
      t.time = value;
      t.at = nextAlarm(value, Date.now());
      if (!t.at) return false;
    } else if (kind === 'pomodoro') {
      Object.assign(t, { kind: 'pomodoro', rounds: 0, onBreak: false, at: Date.now() + POMODORO.work * 60_000 });
    } else {
      const min = Number(value);
      if (!(min > 0 && min <= 1440)) return false;
      t.minutes = min;
      t.at = Date.now() + min * 60_000;
    }
    this.store.update(d => d.list.push(t));
    this.emit('change');
    return true;
  }

  /** Starts a stopped item again, or stops a running one. */
  toggle(id: string): void {
    this.store.update(d => {
      const t = d.list.find(x => x.id === id);
      if (!t) return;
      if (t.at) t.at = 0;
      else if (t.kind === 'alarm') t.at = nextAlarm(t.time ?? '', Date.now());
      else t.at = Date.now() + (t.kind === 'pomodoro' ? POMODORO.work : t.minutes ?? 1) * 60_000;
      t.onBreak = false;
    });
    this.emit('change');
  }

  remove(id: string): void {
    this.store.update(d => {
      d.list = d.list.filter(t => t.id !== id);
    });
    this.emit('change');
  }

  private tick(): void {
    const now = Date.now();
    const due = this.list().filter(t => t.at && t.at <= now);
    if (!due.length) return;
    for (const t of due) {
      const tr = settings.get('general.language') === 'tr';
      const what = t.kind === 'alarm' ? (tr ? 'Alarm' : 'Alarm') + ' ' + t.time : t.kind === 'pomodoro' ? (t.onBreak ? (tr ? 'Mola bitti, çalışmaya devam' : 'Break over, back to work') : (tr ? 'Çalışma bitti, mola zamanı' : 'Work done, take a break')) : (tr ? 'Süre doldu' : 'Time is up');
      const text = t.label ? `${what}: ${t.label}` : what;
      if (Notification.isSupported()) new Notification({ title: 'Zelvo', body: text }).show();
      shell.beep();
      this.onRing(text);
      this.store.update(d => {
        d.list = d.list.map(x => (x.id === t.id ? afterRing(x, now) : x));
      });
    }
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const timers = new Timers();
