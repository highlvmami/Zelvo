import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';

export interface Todo { id: string; text: string; done: boolean }

/** N6: the to-do card of the new tab page. Kept on this computer only. */
class Todos extends EventEmitter {
  private store!: JsonStore<Todo[]>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'todos.json'), () => []);
  }

  list(): Todo[] {
    return this.store.get();
  }

  add(text: string): void {
    const t = text.trim().slice(0, 200);
    if (!t || this.list().length >= 200) return;
    this.store.update(d => d.push({ id: crypto.randomUUID(), text: t, done: false }));
    this.emit('change');
  }

  toggle(id: string): void {
    this.store.update(d => {
      const t = d.find(x => x.id === id);
      if (t) t.done = !t.done;
    });
    this.emit('change');
  }

  /** Without an id every finished item goes. */
  remove(id = ''): void {
    this.store.update(d => {
      for (let i = d.length - 1; i >= 0; i--) if (id ? d[i].id === id : d[i].done) d.splice(i, 1);
    });
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const todos = new Todos();

/** N3: the tabs of the run before this one, when they were not reopened at start. */
export const previousSession: { tabs: { url: string; pinned?: boolean; group?: string }[] } = { tabs: [] };
