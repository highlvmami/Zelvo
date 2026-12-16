import path from 'node:path';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import { DEFAULT_SHORTCUTS, normalizeAccelerator } from './shortcuts';
import { ACTION_LABELS, DEFAULT_GESTURES } from '../shared/actions';

// H4: user-editable keyboard shortcuts and mouse gestures, stored as overrides of the defaults.
interface Data { shortcuts: Record<string, string[]>; gestures: Record<string, string> }

class Keymap extends EventEmitter {
  private store!: JsonStore<Data>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'shortcuts.json'), () => ({ shortcuts: {}, gestures: {} }));
  }

  shortcuts(): Record<string, string[]> {
    return { ...DEFAULT_SHORTCUTS, ...(this.store?.get().shortcuts ?? {}) };
  }

  gestures(): Record<string, string> {
    const g = this.store?.get().gestures;
    return g && Object.keys(g).length ? g : { ...DEFAULT_GESTURES };
  }

  /** Sets one action's keys. A key used by another action is taken away from it. */
  setShortcut(action: string, keys: string[]): void {
    if (!ACTION_LABELS[action]) return;
    const clean = [...new Set(keys.map(normalizeAccelerator).filter(k => /\+?[A-Za-z0-9]/.test(k)))].slice(0, 3);
    const all = this.shortcuts();
    this.store.update(d => {
      for (const [a, ks] of Object.entries(all)) {
        if (a === action) continue;
        const left = ks.filter(k => !clean.includes(normalizeAccelerator(k)));
        if (left.length !== ks.length) d.shortcuts[a] = left;
      }
      d.shortcuts[action] = clean;
    });
    this.emit('change');
  }

  resetShortcut(action: string): void {
    this.store.update(d => {
      delete d.shortcuts[action];
    });
    this.emit('change');
  }

  setGesture(code: string, action: string): void {
    if (!/^[UDLR]{1,6}$/.test(code)) return;
    const g = this.gestures();
    if (action && ACTION_LABELS[action]) g[code] = action;
    else delete g[code];
    this.store.update(d => {
      d.gestures = g;
    });
    this.emit('change');
  }

  resetAll(): void {
    this.store.set({ shortcuts: {}, gestures: {} });
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const keymap = new Keymap();
