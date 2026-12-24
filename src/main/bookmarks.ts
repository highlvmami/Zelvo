import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { JsonStore } from './store';
import { cleanTags } from '../shared/bookmarkhtml';
import type { Bookmark } from '../shared/types';

class BookmarkService extends EventEmitter {
  private store!: JsonStore<Bookmark[]>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'bookmarks.json'), () => []);
  }

  list(query = ''): Bookmark[] {
    const q = query.trim().toLowerCase();
    const all = this.store.get();
    return q ? all.filter(b => b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q) || b.tags?.some(t => t.toLocaleLowerCase('tr').includes(q.replace(/^#/, '')))) : [...all];
  }

  find(url: string): Bookmark | undefined {
    return this.store.get().find(b => b.url === url);
  }

  add(url: string, title: string, folder = ''): Bookmark {
    const existing = this.find(url);
    if (existing) return existing;
    const b: Bookmark = { id: crypto.randomUUID(), url, title: title || url, folder, createdAt: Date.now() };
    this.store.update(d => d.push(b));
    this.emit('change');
    return b;
  }

  update(id: string, patch: Partial<Pick<Bookmark, 'title' | 'url' | 'folder' | 'tags'>>): void {
    this.store.update(d => {
      const b = d.find(x => x.id === id);
      if (!b) return;
      if (typeof patch.title === 'string') b.title = patch.title.slice(0, 500);
      if (typeof patch.url === 'string') b.url = patch.url.slice(0, 4096);
      if (typeof patch.folder === 'string') b.folder = patch.folder.slice(0, 200);
      if (Array.isArray(patch.tags)) b.tags = cleanTags(patch.tags);
    });
    this.emit('change');
  }

  remove(id: string): void {
    this.store.update(d => {
      const i = d.findIndex(b => b.id === id);
      if (i >= 0) d.splice(i, 1);
    });
    this.emit('change');
  }

  removeByUrl(url: string): void {
    const b = this.find(url);
    if (b) this.remove(b.id);
  }

  move(id: string, toIndex: number): void {
    this.store.update(d => {
      const i = d.findIndex(b => b.id === id);
      if (i < 0) return;
      const [b] = d.splice(i, 1);
      d.splice(Math.max(0, Math.min(d.length, toIndex)), 0, b);
    });
    this.emit('change');
  }

  /** Import many at once (used by Chrome import in a later phase). */
  addMany(items: { url: string; title: string; folder?: string; tags?: string[] }[]): number {
    let n = 0;
    const have = new Set(this.store.get().map(b => b.url));
    for (const it of items) {
      if (!have.has(it.url)) {
        have.add(it.url);
        this.store.get().push({ id: crypto.randomUUID(), url: it.url, title: it.title || it.url, folder: it.folder ?? '', ...(it.tags?.length ? { tags: cleanTags(it.tags) } : {}), createdAt: Date.now() });
        n++;
      }
    }
    this.store.update(() => {});
    this.emit('change');
    return n;
  }

  flush(): void {
    this.store?.flush();
  }
}

export const bookmarks = new BookmarkService();
