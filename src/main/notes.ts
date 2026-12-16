import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';

export interface Note {
  id: string;
  title: string;
  body: string;
  updated: number;
}

/** Plain-text notes for the side panel (E1), stored locally. */
class NotesService extends EventEmitter {
  private store!: JsonStore<{ notes: Note[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'notes.json'), () => ({ notes: [] }), 600);
  }

  list(): Note[] {
    return [...this.store.get().notes].sort((a, b) => b.updated - a.updated);
  }

  create(body = ''): Note {
    const n: Note = { id: crypto.randomUUID(), title: '', body: body.slice(0, 200_000), updated: Date.now() };
    this.store.update(d => d.notes.push(n));
    this.emit('change', n.id);
    return n;
  }

  save(id: string, body: string): void {
    this.store.update(d => {
      const n = d.notes.find(x => x.id === id);
      if (!n) return;
      n.body = body.slice(0, 200_000);
      n.title = body.trim().split('\n')[0].slice(0, 80);
      n.updated = Date.now();
    });
    this.emit('change', id);
  }

  remove(id: string): void {
    this.store.update(d => (d.notes = d.notes.filter(x => x.id !== id)));
    this.emit('change', '');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const notes = new NotesService();
