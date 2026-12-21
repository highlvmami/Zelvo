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
  /** K6: the new tab page it sits on; none means the first one. */
  page?: string;
  /** G2: the user's own small picture, as a data URL. */
  icon?: string;
}

const okIcon = (s: string) => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 200_000;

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

  add(title: string, url: string, folder = '', icon = '', page = ''): void {
    if (!/^(https?|file|zelvo):/.test(url)) return;
    this.store.update(d => {
      d.seeded = true;
      d.tiles.push({ id: crypto.randomUUID(), title: title.slice(0, 80) || url, url: url.slice(0, 4096), folder: folder.trim().slice(0, 40), icon: okIcon(icon) ? icon : undefined, page: page || undefined });
    });
    this.emit('change');
  }

  /** An icon of '-' removes it; an empty one keeps it. */
  update(id: string, title: string, url: string, folder = '', icon = ''): void {
    this.store.update(d => {
      const t = d.tiles.find(x => x.id === id);
      if (!t) return;
      t.title = title.slice(0, 80) || t.title;
      t.folder = folder.trim().slice(0, 40);
      if (icon === '-') t.icon = undefined;
      else if (okIcon(icon)) t.icon = icon;
      if (/^(https?|file|zelvo):/.test(url)) t.url = url.slice(0, 4096);
    });
    this.emit('change');
  }

  setFolder(id: string, folder: string): void {
    this.store.update(d => {
      const t = d.tiles.find(x => x.id === id);
      if (t) t.folder = folder.trim().slice(0, 40);
    });
    this.emit('change');
  }

  /** K6: tiles of a deleted page go back to the first page. */
  dropPage(page: string): void {
    this.store.update(d => {
      for (const t of d.tiles) if (t.page === page) delete t.page;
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
