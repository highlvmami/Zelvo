import path from 'node:path';
import { app, powerMonitor, type BrowserWindow } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';

interface Day {
  hosts: Record<string, number>;
  pages: number;
  searches: number;
  blocked: number;
}

const KEEP_DAYS = 90;
const TICK = 5;

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Local browsing statistics (G3): active time per site, pages, searches and blocked requests. */
class StatsService {
  private store!: JsonStore<{ days: Record<string, Day> }>;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'stats.json'), () => ({ days: {} }), 5000);
    const keys = Object.keys(this.store.get().days).sort();
    if (keys.length > KEEP_DAYS) this.store.update(d => keys.slice(0, keys.length - KEEP_DAYS).forEach(k => delete d.days[k]));
  }

  private day(): Day {
    const k = today();
    const d = this.store.get().days;
    return (d[k] ??= { hosts: {}, pages: 0, searches: 0, blocked: 0 });
  }

  private on(): boolean {
    return settings.get<boolean>('stats.enabled');
  }

  /** Counts active time for the focused window's visible tab. */
  track(win: BrowserWindow, activeUrl: () => { url: string; private: boolean } | null): void {
    setInterval(() => {
      if (!this.on() || win.isDestroyed() || !win.isFocused() || win.isMinimized()) return;
      if (powerMonitor.getSystemIdleTime() > 90) return;
      const t = activeUrl();
      if (!t || t.private || !/^https?:/.test(t.url)) return;
      const host = new URL(t.url).hostname.replace(/^www\./, '');
      this.store.update(() => {
        const d = this.day();
        d.hosts[host] = (d.hosts[host] ?? 0) + TICK;
      });
    }, TICK * 1000).unref();
  }

  page(url: string): void {
    if (!this.on() || !/^https?:/.test(url)) return;
    this.store.update(() => {
      const d = this.day();
      d.pages++;
      if (/^https:\/\/www\.google\.[a-z.]+\/search\?/.test(url)) d.searches++;
    });
  }

  blocked(): void {
    if (!this.on()) return;
    this.day().blocked++;
    this.store.update(() => {});
  }

  data(): Record<string, Day> {
    return this.store.get().days;
  }

  clear(): void {
    this.store.set({ days: {} });
  }

  flush(): void {
    this.store?.flush();
  }
}

export const stats = new StatsService();
