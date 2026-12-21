import fs from 'node:fs';
import path from 'node:path';
import { app, net } from 'electron';
import { settings } from './settings-service';
import { BUILTIN_FILTERS, emptyFilters, parseFilterList, shouldBlock, type FilterSet } from '../shared/filters';
import { splitList } from '../shared/search';

const LISTS = {
  ads: 'https://easylist.to/easylist/easylist.txt',
  trackers: 'https://easylist.to/easylist/easyprivacy.txt',
} as const;
type ListId = keyof typeof LISTS;
const DAY = 86_400_000;

/** Ad and tracker blocker (D1) using the free EasyList / EasyPrivacy lists. */
class AdBlocker {
  private sets: Record<ListId | 'builtin', FilterSet> = { ads: emptyFilters(), trackers: emptyFilters(), builtin: emptyFilters() };
  private dir = '';
  onBlocked?: (webContentsId: number, host: string) => void;

  init(): void {
    this.dir = path.join(app.getPath('userData'), 'filters');
    this.sets.builtin = parseFilterList(BUILTIN_FILTERS);
    // Parsed when the first web request comes, or once the window is up, so startup is not held up.
    setTimeout(() => this.load(), 2500).unref();
    setTimeout(() => this.refresh(false), 8000).unref();
    setInterval(() => this.refresh(false), DAY / 4).unref();
  }

  private loaded = false;
  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    for (const id of Object.keys(LISTS) as ListId[]) {
      const file = path.join(this.dir, id + '.txt');
      try {
        if (fs.existsSync(file)) this.sets[id] = parseFilterList(fs.readFileSync(file, 'utf8'));
      } catch {
        /* ignore broken cache */
      }
    }
  }

  stats(): { ads: number; trackers: number; updated: number } {
    this.load();
    const age = (id: ListId) => {
      try {
        return fs.statSync(path.join(this.dir, id + '.txt')).mtimeMs;
      } catch {
        return 0;
      }
    };
    const size = (s: FilterSet) => s.block.size + s.blockThirdParty.size;
    return { ads: size(this.sets.ads), trackers: size(this.sets.trackers), updated: Math.max(age('ads'), age('trackers')) };
  }

  async refresh(force: boolean): Promise<boolean> {
    if (!force && !settings.get<boolean>('privacy.adblockUpdate')) return false;
    let ok = true;
    fs.mkdirSync(this.dir, { recursive: true });
    for (const id of Object.keys(LISTS) as ListId[]) {
      const file = path.join(this.dir, id + '.txt');
      try {
        if (!force && fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < DAY) continue;
        const res = await net.fetch(LISTS[id], { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const text = await res.text();
        if (!text.includes('[Adblock')) throw new Error('not a filter list');
        fs.writeFileSync(file, text);
        this.sets[id] = parseFilterList(text);
      } catch {
        ok = false;
      }
    }
    return ok;
  }

  private allowedSite(pageHost: string): boolean {
    if (!pageHost) return false;
    const host = pageHost.replace(/^www\./, '');
    return splitList(settings.get<string>('privacy.adblockAllow')).some(s => host === s || host.endsWith('.' + s));
  }

  /** Decides whether a sub-resource request should be cancelled. */
  check(url: string, pageUrl: string, resourceType: string, webContentsId?: number): boolean {
    if (resourceType === 'mainFrame') return false;
    const ads = settings.get<boolean>('privacy.adblock');
    const trackers = settings.get<boolean>('privacy.trackers');
    if (!ads && !trackers) return false;
    let host = '';
    let pageHost = '';
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:' && u.protocol !== 'ws:' && u.protocol !== 'wss:') return false;
      host = u.hostname;
      pageHost = pageUrl ? new URL(pageUrl).hostname : '';
    } catch {
      return false;
    }
    if (this.allowedSite(pageHost)) return false;
    this.load();
    const hit = (ads && (shouldBlock(this.sets.ads, host, pageHost) || shouldBlock(this.sets.builtin, host, pageHost))) ||
      (trackers && shouldBlock(this.sets.trackers, host, pageHost));
    if (hit && webContentsId !== undefined) this.onBlocked?.(webContentsId, host);
    return hit;
  }

  toggleSite(pageHost: string): boolean {
    const host = pageHost.replace(/^www\./, '');
    const list = splitList(settings.get<string>('privacy.adblockAllow'));
    const on = list.includes(host);
    const next = on ? list.filter(x => x !== host) : [...list, host];
    settings.set('privacy.adblockAllow', next.join(', '));
    return !on;
  }

  isSiteAllowed(pageHost: string): boolean {
    return this.allowedSite(pageHost);
  }
}

export const adblock = new AdBlocker();
