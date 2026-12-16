import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, BrowserWindow, Notification, session } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { diffLines } from '../shared/watchdiff';

// J2: page watcher. Watched pages are loaded in a hidden, muted, sandboxed window while Zelvo runs.
export interface Watch {
  id: string;
  url: string;
  title: string;
  minutes: number;
  text: string;
  checkedAt: number;
  changedAt: number;
  unseen: boolean;
  added: string[];
  removed: string[];
  error?: boolean;
}

export const INTERVALS = [15, 60, 180, 720, 1440];
const MAX_TEXT = 40_000;

class Watcher extends EventEmitter {
  private store!: JsonStore<{ watches: Watch[] }>;
  private busy = false;
  onOpen: () => void = () => {};

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'watches.json'), () => ({ watches: [] }), 1000);
    // Its own in-memory session: no logins, no permissions, no downloads.
    const ses = session.fromPartition('zelvo-watch');
    ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    ses.setPermissionCheckHandler(() => false);
    ses.on('will-download', e => e.preventDefault());
    ses.setUserAgent(app.userAgentFallback);
    setInterval(() => this.tick(), 60_000).unref();
  }

  list(): Omit<Watch, 'text'>[] {
    return this.store.get().watches.map(({ text: _t, ...w }) => w);
  }

  add(url: string, title: string): boolean {
    if (!/^https?:/.test(url)) return false;
    const all = this.store.get().watches;
    if (all.some(w => w.url === url)) return true;
    if (all.length >= 50) return false;
    const w: Watch = { id: crypto.randomUUID(), url, title: title || url, minutes: 60, text: '', checkedAt: 0, changedAt: 0, unseen: false, added: [], removed: [] };
    this.store.update(d => d.watches.push(w));
    this.changed();
    this.check(w.id);
    return true;
  }

  remove(id: string): void {
    this.store.update(d => {
      d.watches = d.watches.filter(w => w.id !== id);
    });
    this.changed();
  }

  setInterval(id: string, minutes: number): void {
    this.patch(id, { minutes: INTERVALS.includes(minutes) ? minutes : 60 });
  }

  seen(id: string): void {
    this.patch(id, { unseen: false });
  }

  private patch(id: string, p: Partial<Watch>): void {
    this.store.update(d => {
      const w = d.watches.find(x => x.id === id);
      if (w) Object.assign(w, p);
    });
    this.changed();
  }

  private changed(): void {
    this.emit('change');
  }

  private async tick(): Promise<void> {
    const due = this.store.get().watches.find(w => Date.now() - w.checkedAt >= w.minutes * 60_000);
    if (due) await this.check(due.id);
  }

  /** One page at a time. */
  async check(id: string): Promise<void> {
    const w = this.store.get().watches.find(x => x.id === id);
    if (!w || this.busy) return;
    this.busy = true;
    let win: BrowserWindow | null = null;
    try {
      win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { partition: 'zelvo-watch', sandbox: true, contextIsolation: true, nodeIntegration: false, images: false } });
      const wc = win.webContents;
      wc.setAudioMuted(true);
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      await Promise.race([wc.loadURL(w.url), new Promise((_r, fail) => setTimeout(() => fail(new Error('timeout')), 30_000))]);
      await new Promise(r => setTimeout(r, 2500));
      const text = String(await wc.executeJavaScriptInIsolatedWorld(1014, [{ code: 'document.body ? document.body.innerText : ""' }])).slice(0, MAX_TEXT);
      const patch: Partial<Watch> = { checkedAt: Date.now(), error: false };
      if (text.trim()) {
        const d = w.text ? diffLines(w.text, text) : { added: [], removed: [] };
        if (d.added.length || d.removed.length) {
          Object.assign(patch, { changedAt: Date.now(), unseen: true, added: d.added.slice(0, 30), removed: d.removed.slice(0, 30) });
          this.notify(w);
        }
        patch.text = text;
        if (w.title === w.url && wc.getTitle()) patch.title = wc.getTitle().slice(0, 300);
      }
      this.patch(id, patch);
    } catch {
      this.patch(id, { checkedAt: Date.now(), error: true });
    } finally {
      win?.destroy();
      this.busy = false;
    }
  }

  private notify(w: Watch): void {
    if (!Notification.isSupported()) return;
    const tr = settings.get('general.language') === 'tr';
    const n = new Notification({ title: tr ? 'Takip ettiğin sayfa değişti' : 'A watched page changed', body: w.title });
    n.on('click', () => this.onOpen());
    n.show();
  }

  flush(): void {
    this.store?.flush();
  }
}

export const watcher = new Watcher();
