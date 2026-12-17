import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import { history } from './history';

export interface Tile {
  id: string;
  title: string;
  url: string;
  folder?: string;
}

/** Quick access tiles on the new tab page (B5). Starts from the most visited sites. */
class TileService extends EventEmitter {
  private store!: JsonStore<{ seeded: boolean; tiles: Tile[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'tiles.json'), () => ({ seeded: false, tiles: [] }));
  }

  list(): Tile[] {
    const d = this.store.get();
    if (!d.seeded) {
      const top = history.topSites(8);
      if (top.length) {
        d.tiles = top.map(t => ({ id: crypto.randomUUID(), title: t.title, url: t.url }));
        d.seeded = true;
        this.store.set(d);
      }
    }
    return d.tiles;
  }

  add(title: string, url: string, folder = ''): void {
    if (!/^(https?|file|zelvo):/.test(url)) return;
    this.store.update(d => {
      d.seeded = true;
      d.tiles.push({ id: crypto.randomUUID(), title: title.slice(0, 80) || url, url: url.slice(0, 4096), folder: folder.trim().slice(0, 40) });
    });
    this.emit('change');
  }

  update(id: string, title: string, url: string, folder = ''): void {
    this.store.update(d => {
      const t = d.tiles.find(x => x.id === id);
      if (!t) return;
      t.title = title.slice(0, 80) || t.title;
      t.folder = folder.trim().slice(0, 40);
      if (/^(https?|file|zelvo):/.test(url)) t.url = url.slice(0, 4096);
    });
    this.emit('change');
  }

  remove(id: string): void {
    this.store.update(d => {
      d.seeded = true;
      d.tiles = d.tiles.filter(t => t.id !== id);
    });
    this.emit('change');
  }

  move(id: string, to: number): void {
    this.store.update(d => {
      const i = d.tiles.findIndex(t => t.id === id);
      if (i < 0) return;
      const [t] = d.tiles.splice(i, 1);
      d.tiles.splice(Math.max(0, Math.min(d.tiles.length, to)), 0, t);
    });
    this.emit('change');
  }

  flush(): void {
    this.store?.flush();
  }
}

export const tiles = new TileService();
