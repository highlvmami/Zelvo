import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';

interface Term { q: string; n: number; last: number }

/** Words that were searched on Google, with how often. Kept on this computer only. */
class Searches {
  private store!: JsonStore<{ terms: Term[] }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'searches.json'), () => ({ terms: [] }), 1500);
  }

  /** Reads the words from an address of Google's results page. The operators Zelvo adds are left out. */
  fromUrl(url: string, priv: boolean): void {
    if (priv || !this.store) return;
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return;
    }
    if (!/^(www\.)?google\.[a-z.]+$/.test(u.hostname) || u.pathname !== '/search' || u.searchParams.get('start')) return;
    const q = (u.searchParams.get('q') ?? '')
      .replace(/\s*\((?:site:\S+(?:\s+OR\s+)?)+\)/g, '')
      .replace(/\s*-?site:\S+/g, '')
      .replace(/\s*filetype:\S+/g, '')
      .trim()
      .slice(0, 120);
    if (q.length >= 2) this.add(q);
  }

  add(q: string): void {
    this.store.update(d => {
      const t = d.terms.find(x => x.q.toLowerCase() === q.toLowerCase());
      if (t) {
        t.n++;
        t.last = Date.now();
      } else d.terms.push({ q, n: 1, last: Date.now() });
      if (d.terms.length > 600) d.terms = d.terms.sort((a, b) => b.last - a.last).slice(0, 500);
    });
  }

  match(prefix: string, limit: number): string[] {
    const p = prefix.toLowerCase();
    return this.store.get().terms
      .filter(t => t.q.toLowerCase().startsWith(p) && t.q.toLowerCase() !== p)
      .sort((a, b) => b.n - a.n || b.last - a.last)
      .slice(0, limit)
      .map(t => t.q);
  }

  top(limit: number): Term[] {
    return [...this.store.get().terms].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit);
  }

  remove(q: string): void {
    this.store.update(d => {
      d.terms = d.terms.filter(t => t.q !== q);
    });
  }

  clearSince(since: number): void {
    this.store.update(d => {
      d.terms = d.terms.filter(t => t.last < since);
    });
  }

  clear(): void {
    this.store.update(d => {
      d.terms = [];
    });
  }

  flush(): void {
    this.store?.flush();
  }
}

export const searches = new Searches();
