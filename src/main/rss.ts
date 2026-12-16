import path from 'node:path';
import { EventEmitter } from 'node:events';
import { app, net } from 'electron';
import { JsonStore } from './store';
import { parseFeed, type FeedItem } from '../shared/feed';

export interface Source { url: string; title: string }

class Rss extends EventEmitter {
  private store!: JsonStore<{ sources: Source[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'feeds.json'), () => ({ sources: [] }), 300);
  }

  sources(): Source[] {
    return this.store.get().sources;
  }

  private async fetch(url: string): Promise<ReturnType<typeof parseFeed>> {
    const res = await net.fetch(url, { signal: AbortSignal.timeout(15_000), credentials: 'omit' });
    if (!res.ok) return null;
    return parseFeed((await res.text()).slice(0, 3_000_000));
  }

  async add(url: string): Promise<boolean> {
    if (!/^https?:\/\//i.test(url)) return false;
    if (this.sources().some(s => s.url === url)) return true;
    const feed = await this.fetch(url).catch(() => null);
    if (!feed) return false;
    this.store.update(d => d.sources.push({ url, title: feed.title || url }));
    this.emit('change');
    return true;
  }

  remove(url: string): void {
    this.store.update(d => {
      d.sources = d.sources.filter(s => s.url !== url);
    });
    this.emit('change');
  }

  /** Newest first, across all sources. */
  async items(): Promise<(FeedItem & { source: string })[]> {
    const all = await Promise.all(this.sources().map(async s => (await this.fetch(s.url).catch(() => null))?.items.map(i => ({ ...i, source: s.title })) ?? []));
    return all.flat().sort((a, b) => b.date - a.date).slice(0, 200);
  }

  flush(): void {
    this.store?.flush();
  }
}

export const rss = new Rss();
