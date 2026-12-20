import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';

export interface ReadItem { url: string; title: string; ts: number; read: boolean; tag?: string }

/** E1: pages kept to read later. */
class ReadingList {
  private store!: JsonStore<ReadItem[]>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'readinglist.json'), () => []);
  }

  list(): ReadItem[] {
    return this.store.get();
  }

  add(url: string, title: string): boolean {
    if (!/^(https?|file):/.test(url) || this.list().some(x => x.url === url)) return false;
    this.store.update(d => d.unshift({ url: url.slice(0, 4096), title: (title || url).slice(0, 200), ts: Date.now(), read: false }));
    return true;
  }

  toggle(url: string): void {
    this.store.update(d => {
      const x = d.find(i => i.url === url);
      if (x) x.read = !x.read;
    });
  }

  /** D2: one short label per page, like a folder. Empty removes it. */
  setTag(url: string, tag: string): void {
    this.store.update(d => {
      const x = d.find(i => i.url === url);
      if (x) x.tag = tag.trim().slice(0, 24) || undefined;
    });
  }

  remove(url: string): void {
    this.store.set(this.list().filter(x => x.url !== url));
  }

  flush(): void {
    this.store?.flush();
  }
}

export const readingList = new ReadingList();
