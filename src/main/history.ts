import path from 'node:path';
import { app } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import type { HistoryEntry } from '../shared/types';

interface HistoryData {
  nextId: number;
  entries: HistoryEntry[];
}

const MAX_ENTRIES = 100_000;
const DAY = 86_400_000;

/** Whether the address belongs to the site or one of its subdomains. */
export function onSite(url: string, site: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === site || host.endsWith('.' + site);
  } catch {
    return false;
  }
}

class HistoryService {
  private store!: JsonStore<HistoryData>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'history.json'), () => ({ nextId: 1, entries: [] }), 1500);
    this.prune();
  }

  private prune(): void {
    const days = settings.get<number>('privacy.historyDays') || 90;
    const limit = Date.now() - days * DAY;
    this.store.update(d => {
      d.entries = d.entries.filter(e => e.visitedAt >= limit).slice(-MAX_ENTRIES);
    });
  }

  record(url: string, title: string): void {
    if (!settings.get<boolean>('privacy.saveHistory')) return;
    if (!/^https?:|^file:/.test(url)) return;
    this.store.update(d => {
      const last = d.entries[d.entries.length - 1];
      if (last && last.url === url) {
        last.visitedAt = Date.now();
        if (title) last.title = title;
        return;
      }
      const prevVisits = d.entries.reduce((n, e) => (e.url === url ? Math.max(n, e.visits) : n), 0);
      d.entries.push({ id: d.nextId++, url, title: title || url, visitedAt: Date.now(), visits: prevVisits + 1 });
      if (d.entries.length > MAX_ENTRIES) d.entries.splice(0, d.entries.length - MAX_ENTRIES);
    });
  }

  updateTitle(url: string, title: string): void {
    const d = this.store.get();
    for (let i = d.entries.length - 1; i >= Math.max(0, d.entries.length - 20); i--) {
      if (d.entries[i].url === url) {
        d.entries[i].title = title;
        this.store.update(() => {});
        return;
      }
    }
  }

  /** B2: `from` and `to` (ms, 0 for open) and `site` narrow the list; a site takes its subdomains with it. */
  list(query = '', offset = 0, limit = 200, from = 0, to = 0, site = ''): HistoryEntry[] {
    const q = query.trim().toLowerCase();
    const out: HistoryEntry[] = [];
    const entries = this.store.get().entries;
    let skipped = 0;
    for (let i = entries.length - 1; i >= 0 && out.length < limit; i--) {
      const e = entries[i];
      if (e.visitedAt < from || (to && e.visitedAt >= to)) continue;
      if (site && !onSite(e.url, site)) continue;
      if (q && !e.title.toLowerCase().includes(q) && !e.url.toLowerCase().includes(q)) continue;
      if (skipped++ < offset) continue;
      out.push(e);
    }
    return out;
  }

  titleOf(url: string): string {
    const list = this.store.get().entries;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].url === url) return list[i].title;
    return '';
  }

  /** Ranked matches for the address bar: frecency (visits weighted by recency). */
  suggest(query: string, limit = 6): HistoryEntry[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const best = new Map<string, { e: HistoryEntry; score: number }>();
    const now = Date.now();
    for (const e of this.store.get().entries) {
      const url = e.url.toLowerCase();
      const title = e.title.toLowerCase();
      const bare = url.replace(/^https?:\/\/(www\.)?/, '');
      let match = 0;
      if (bare.startsWith(q)) match = 3;
      else if (url.includes(q)) match = 1.5;
      else if (title.includes(q)) match = 1;
      if (!match) continue;
      const ageDays = (now - e.visitedAt) / DAY;
      const score = match * (1 + Math.log2(1 + e.visits)) * (1 / (1 + ageDays / 7));
      const prev = best.get(e.url);
      if (!prev || prev.score < score) best.set(e.url, { e, score });
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.e);
  }

  /** Most visited sites (one entry per host) for quick access tiles. */
  topSites(limit = 8): { url: string; title: string }[] {
    const byHost = new Map<string, { url: string; title: string; score: number }>();
    for (const e of this.store.get().entries) {
      let host = '';
      try {
        host = new URL(e.url).host;
      } catch {
        continue;
      }
      const cur = byHost.get(host);
      if (cur) cur.score += 1;
      else byHost.set(host, { url: new URL(e.url).origin + '/', title: e.title, score: 1 });
    }
    return [...byHost.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /** Bulk import (H1). Keeps the list sorted by visit time and skips exact duplicates. */
  importMany(items: { url: string; title: string; visitedAt: number; visits: number }[]): number {
    const d = this.store.get();
    const seen = new Set(d.entries.map(e => e.url + '|' + e.visitedAt));
    let n = 0;
    for (const it of items) {
      if (!/^https?:/.test(it.url) || seen.has(it.url + '|' + it.visitedAt)) continue;
      d.entries.push({ id: d.nextId++, url: it.url, title: it.title || it.url, visitedAt: it.visitedAt, visits: Math.max(1, it.visits) });
      n++;
    }
    d.entries.sort((a, b) => a.visitedAt - b.visitedAt);
    if (d.entries.length > MAX_ENTRIES) d.entries.splice(0, d.entries.length - MAX_ENTRIES);
    this.store.update(() => {});
    return n;
  }

  remove(id: number): void {
    this.store.update(d => {
      d.entries = d.entries.filter(e => e.id !== id);
    });
  }

  clear(sinceMs?: number): void {
    this.store.update(d => {
      d.entries = sinceMs ? d.entries.filter(e => e.visitedAt < sinceMs) : [];
    });
  }

  flush(): void {
    this.store?.flush();
  }
}

export const history = new HistoryService();
