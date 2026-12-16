import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import type { SavedSession } from '../shared/types';

/** Named, saved sessions (A5). The automatic "last session" lives in session.json (main.ts). */
class SessionService extends EventEmitter {
  private store!: JsonStore<SavedSession[]>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'saved-sessions.json'), () => []);
  }

  list(): SavedSession[] {
    return [...this.store.get()].sort((a, b) => b.savedAt - a.savedAt);
  }

  save(name: string, tabs: SavedSession['tabs']): SavedSession {
    const s: SavedSession = { id: crypto.randomUUID(), name: name.trim().slice(0, 80) || new Date().toLocaleString(), savedAt: Date.now(), tabs };
    this.store.update(d => d.push(s));
    this.emit('change');
    return s;
  }

  get(id: string): SavedSession | undefined {
    return this.store.get().find(s => s.id === id);
  }

  rename(id: string, name: string): void {
    this.store.update(d => {
      const s = d.find(x => x.id === id);
      if (s) s.name = name.trim().slice(0, 80) || s.name;
    });
    this.emit('change');
  }

  remove(id: string): void {
    this.store.update(d => {
      const i = d.findIndex(x => x.id === id);
      if (i >= 0) d.splice(i, 1);
    });
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const sessions = new SessionService();
