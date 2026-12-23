import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { bookmarks } from './bookmarks';
import { history } from './history';

// H1: import bookmarks and history from Chromium-based browsers installed on this PC.
// Everything is read from local files; passwords and cookies are never touched.

export interface SourceProfile {
  id: string;
  browser: string;
  profile: string;
  name: string;
  dir: string;
  hasBookmarks: boolean;
  hasHistory: boolean;
}

const WIN_BROWSERS: { browser: string; rel: string }[] = [
  { browser: 'Google Chrome', rel: 'Google/Chrome/User Data' },
  { browser: 'Microsoft Edge', rel: 'Microsoft/Edge/User Data' },
  { browser: 'Brave', rel: 'BraveSoftware/Brave-Browser/User Data' },
  { browser: 'Vivaldi', rel: 'Vivaldi/User Data' },
  { browser: 'Chromium', rel: 'Chromium/User Data' },
];

const LINUX_BROWSERS: { browser: string; rel: string }[] = [
  { browser: 'Google Chrome', rel: 'google-chrome' },
  { browser: 'Microsoft Edge', rel: 'microsoft-edge' },
  { browser: 'Brave', rel: 'BraveSoftware/Brave-Browser' },
  { browser: 'Vivaldi', rel: 'vivaldi' },
  { browser: 'Chromium', rel: 'chromium' },
];

export function findProfiles(): SourceProfile[] {
  const isLinux = process.platform === 'linux';
  const base = isLinux
    ? (process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'))
    : (process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'));
  const browsers = isLinux ? LINUX_BROWSERS : WIN_BROWSERS;
  const out: SourceProfile[] = [];
  for (const b of browsers) {
    const root = path.join(base, b.rel);
    if (!fs.existsSync(root)) continue;
    let names: Record<string, { name?: string }> = {};
    try {
      names = JSON.parse(fs.readFileSync(path.join(root, 'Local State'), 'utf8'))?.profile?.info_cache ?? {};
    } catch {
      /* no Local State */
    }
    const dirs = new Set(['Default', ...Object.keys(names)]);
    for (const d of fs.readdirSync(root)) if (/^Profile \d+$/.test(d)) dirs.add(d);
    for (const d of dirs) {
      const dir = path.join(root, d);
      const hasBookmarks = fs.existsSync(path.join(dir, 'Bookmarks'));
      const hasHistory = fs.existsSync(path.join(dir, 'History'));
      if (!hasBookmarks && !hasHistory) continue;
      out.push({ id: b.browser + '|' + d, browser: b.browser, profile: d, name: names[d]?.name || d, dir, hasBookmarks, hasHistory });
    }
  }
  return out;
}

interface ChromeNode { type: 'url' | 'folder'; name: string; url?: string; children?: ChromeNode[] }

export function parseChromeBookmarks(json: string): { url: string; title: string; folder: string }[] {
  const data = JSON.parse(json) as { roots: Record<string, ChromeNode> };
  const out: { url: string; title: string; folder: string }[] = [];
  const walk = (n: ChromeNode, folder: string) => {
    if (n.type === 'url' && n.url && /^(https?|file):/.test(n.url)) out.push({ url: n.url, title: n.name || n.url, folder });
    const sub = n.type === 'folder' ? (folder ? folder + '/' : '') + (n.name || '') : folder;
    for (const c of n.children ?? []) walk(c, sub);
  };
  for (const [key, root] of Object.entries(data.roots ?? {})) {
    if (!root || typeof root !== 'object' || !('children' in root)) continue;
    // The bar's own name ("Bookmarks bar") is not a useful folder.
    for (const c of root.children ?? []) walk(c, key === 'bookmark_bar' ? '' : root.name || key);
  }
  return out;
}

/** Chromium stores times as microseconds since 1601-01-01. */
export function chromeTime(us: number | bigint): number {
  return Math.round(Number(us) / 1000 - 11_644_473_600_000);
}

export async function importProfile(p: SourceProfile, what: { bookmarks: boolean; history: boolean }): Promise<{ bookmarks: number; history: number; error?: string }> {
  const res: { bookmarks: number; history: number; error?: string } = { bookmarks: 0, history: 0 };
  if (what.bookmarks && p.hasBookmarks) {
    try {
      const items = parseChromeBookmarks(fs.readFileSync(path.join(p.dir, 'Bookmarks'), 'utf8')).map(b => ({ ...b, folder: b.folder ? `${p.browser}/${b.folder}` : p.browser }));
      res.bookmarks = bookmarks.addMany(items);
    } catch {
      res.error = 'bookmarks';
    }
  }
  if (what.history && p.hasHistory) {
    // The live file is locked while the browser runs, so read a copy.
    const tmp = path.join(app.getPath('temp'), `zelvo-import-${Date.now()}.db`);
    try {
      fs.copyFileSync(path.join(p.dir, 'History'), tmp);
      const { DatabaseSync } = await import('node:sqlite');
      const db = new DatabaseSync(tmp, { readOnly: true });
      // Chromium time: microseconds since 1601. Read it as milliseconds so it fits in a JS number.
      const since = Math.round((Date.now() - 365 * 86_400_000 + 11_644_473_600_000) * 1000);
      let rows: { url: string; title: string; visits: number; t: number }[] = [];
      try {
        rows = db.prepare('SELECT url, title, visit_count AS visits, last_visit_time / 1000 AS t FROM urls WHERE hidden = 0 AND last_visit_time > ? ORDER BY last_visit_time DESC LIMIT 50000').all(BigInt(since)) as { url: string; title: string; visits: number; t: number }[];
      } finally {
        db.close();
      }
      res.history = history.importMany(rows.map(r => ({ url: r.url, title: r.title, visits: r.visits, visitedAt: chromeTime(r.t * 1000) })));
    } catch (e) {
      console.error('history import failed', e);
      res.error = res.error ? 'both' : 'history';
    } finally {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {
        /* cleaned up by the OS later */
      }
    }
  }
  return res;
}
