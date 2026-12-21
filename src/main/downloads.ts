import { downloadFolder } from '../shared/downloadkind';
import { createHash } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, dialog, shell, Notification, type DownloadItem, type Session, BrowserWindow } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import type { DownloadInfo } from '../shared/types';

const RISKY = /\.(exe|msi|msix|appx|bat|cmd|com|scr|pif|cpl|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|reg|jar|msc|application|gadget|inf)$/i;

class DownloadService extends EventEmitter {
  private store!: JsonStore<DownloadInfo[]>;
  private live = new Map<string, DownloadItem>();
  private lastBytes = new Map<string, { t: number; b: number }>();
  private mainSession: Session | null = null;
  private resuming = new Map<string, string>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'downloads.json'), () => []);
    // Anything still "in progress" from a previous run was interrupted; it can continue if the partial file is there.
    this.store.update(d => {
      for (const x of d) {
        if (x.state === 'progressing' || x.state === 'paused') x.state = 'interrupted';
        if (x.state === 'interrupted') x.canResume = this.resumable(x);
      }
    });
  }

  private resumable(x: DownloadInfo): boolean {
    try {
      return !!x.urlChain?.length && !!x.savePath && fs.statSync(x.savePath).size > 0;
    } catch {
      return false;
    }
  }

  attach(ses: Session, main = false): void {
    if (main) this.mainSession = ses;
    ses.on('will-download', (_e, item) => this.handle(item));
  }

  /** Keep partial files on exit so they can be resumed next time. */
  pauseAllForExit(): void {
    for (const [id, item] of this.live) {
      try {
        if (item.getState() === 'progressing') item.pause();
      } catch {
        /* ignore */
      }
      const info = this.list().find(x => x.id === id);
      if (info) {
        info.state = 'interrupted';
        info.received = item.getReceivedBytes();
      }
    }
    this.store?.flush();
  }

  private uniquePath(dir: string, name: string): string {
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    let p = path.join(dir, name);
    for (let i = 1; fs.existsSync(p); i++) p = path.join(dir, `${base} (${i})${ext}`);
    return p;
  }

  private handle(item: DownloadItem): void {
    // A download we re-created after a restart: continue the existing entry.
    const resumeId = this.resuming.get(item.getSavePath());
    if (resumeId) {
      this.resuming.delete(item.getSavePath());
      const info = this.list().find(x => x.id === resumeId);
      if (info) return this.track(item, info, true);
    }
    const id = crypto.randomUUID();
    const dir = settings.get<string>('downloads.directory') || app.getPath('downloads');
    const name = item.getFilename() || 'download';
    if (settings.get<boolean>('downloads.askWhere')) {
      item.setSaveDialogOptions({ defaultPath: path.join(dir, name) });
    } else {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch {
        /* ignore */
      }
      // D3: a sub-folder by file type.
      const kind = settings.get<boolean>('downloads.sortByType') ? downloadFolder(name, settings.get('general.language') !== 'en') : '';
      const target = kind ? path.join(dir, kind) : dir;
      try {
        fs.mkdirSync(target, { recursive: true });
      } catch {
        /* ignore */
      }
      item.setSavePath(this.uniquePath(target, name));
    }
    const info: DownloadInfo = {
      id, url: item.getURL(), filename: name, savePath: item.getSavePath(), received: 0,
      total: item.getTotalBytes(), state: 'progressing', startedAt: Date.now(), speed: 0, canResume: false,
    };
    this.store.update(d => d.unshift(info));
    this.emit('started', info);
    this.track(item, info, false);
    if (settings.get<boolean>('downloads.warnRisky') && RISKY.test(name)) void this.confirmRisky(item, name);
  }

  /** G3: programs and scripts wait for a yes before they finish. */
  private async confirmRisky(item: DownloadItem, name: string): Promise<void> {
    try {
      item.pause();
    } catch {
      /* already done */
    }
    const tr = settings.get('general.language') !== 'en';
    let host = '';
    try {
      host = new URL(item.getURL()).hostname;
    } catch {
      /* data or blob address */
    }
    const opts = { type: 'warning' as const, buttons: tr ? ['İptal et', 'Yine de indir'] : ['Cancel', 'Download anyway'], defaultId: 0, cancelId: 0, noLink: true,
      message: tr ? `"${name}" bilgisayarında çalışabilen bir dosya` : `"${name}" is a file that can run on your computer`,
      detail: (host ? (tr ? `Kaynak: ${host}\n\n` : `From: ${host}\n\n`) : '') + (tr ? 'Yalnızca güvendiğin bir yerden geldiyse indir. Tanımadığın programlar bilgisayarına zarar verebilir.' : 'Only download it if you trust where it came from. Unknown programs can harm your computer.') };
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    const r = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    try {
      if (r.response === 1) item.resume();
      else item.cancel();
    } catch {
      /* the download ended meanwhile */
    }
  }

  /** F1: items held back for a moment to keep to the speed limit. */
  private throttled = new Set<string>();
  private limitBase = new Map<string, { t: number; b: number }>();

  /** F2: the next time of day HH:MM, as ms. */
  private nextAt(hhmm: string): number {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    const d = new Date();
    d.setHours(m ? Math.min(23, Number(m[1])) : 2, m ? Math.min(59, Number(m[2])) : 0, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  private track(item: DownloadItem, info: DownloadInfo, resumed: boolean): void {
    const id = info.id;
    // F2: a download started while the night schedule is on waits until that time.
    if (!resumed && settings.get<boolean>('downloads.scheduleOn') && item.getURL().startsWith('http')) {
      const at = this.nextAt(settings.get<string>('downloads.scheduleAt'));
      info.scheduledFor = at;
      item.pause();
      const timer = setTimeout(() => {
        info.scheduledFor = undefined;
        if (this.live.get(id) === item && item.isPaused() && item.canResume()) item.resume();
        this.emit('change');
      }, at - Date.now());
      timer.unref();
    }
    this.live.set(id, item);
    const remember = () => {
      info.urlChain = item.getURLChain();
      info.mime = item.getMimeType();
      info.etag = item.getETag();
      info.lastModified = item.getLastModifiedTime();
      info.startTime = item.getStartTime();
    };
    remember();
    if (resumed) {
      info.state = 'progressing';
      item.resume();
    }
    this.emit('change');

    item.on('updated', (_e, state) => {
      remember();
      info.savePath = item.getSavePath();
      if (info.savePath) info.filename = path.basename(info.savePath);
      info.received = item.getReceivedBytes();
      info.total = item.getTotalBytes();
      info.state = state === 'interrupted' ? 'interrupted' : item.isPaused() && !this.throttled.has(id) ? 'paused' : 'progressing';
      // F1: keep to the speed limit by pausing for the time the extra bytes would have taken.
      const limit = (settings.get<number>('downloads.speedLimit') || 0) * 1024;
      if (limit > 0 && state === 'progressing' && !item.isPaused() && !info.scheduledFor) {
        const nowT = Date.now();
        const base = this.limitBase.get(id) ?? { t: nowT, b: item.getReceivedBytes() };
        this.limitBase.set(id, base);
        const got = item.getReceivedBytes() - base.b;
        const allowed = (limit * (nowT - base.t)) / 1000;
        if (got > allowed + 65536) {
          const wait = Math.min(5000, ((got - allowed) / limit) * 1000);
          this.throttled.add(id);
          item.pause();
          setTimeout(() => {
            if (this.throttled.delete(id) && this.live.get(id) === item && item.canResume()) item.resume();
          }, wait);
        }
        if (nowT - base.t > 10_000) this.limitBase.set(id, { t: nowT, b: item.getReceivedBytes() });
      } else this.limitBase.delete(id);
      info.canResume = item.canResume();
      const now = Date.now();
      const prev = this.lastBytes.get(id);
      if (prev && now > prev.t) info.speed = Math.max(0, ((info.received - prev.b) * 1000) / (now - prev.t));
      this.lastBytes.set(id, { t: now, b: info.received });
      this.store.update(() => {});
      this.emit('change');
      this.updateTaskbar();
    });
    item.once('done', (_e, state) => {
      info.received = item.getReceivedBytes();
      info.state = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
      info.speed = 0;
      info.canResume = false;
      this.live.delete(id);
      this.lastBytes.delete(id);
      this.throttled.delete(id);
      this.limitBase.delete(id);
      info.scheduledFor = undefined;
      this.store.update(() => {});
      this.emit('change');
      this.emit('done', info);
      if (info.state === 'completed' && settings.get<boolean>('downloads.notify') && Notification.isSupported()) {
        const n = new Notification({ title: settings.get('general.language') === 'en' ? 'Download finished' : 'İndirme bitti', body: info.filename });
        n.on('click', () => void this.open(info.id));
        n.show();
      }
      this.updateTaskbar();
    });
  }

  private updateTaskbar(): void {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    const active = this.list().filter(d => d.state === 'progressing' && d.total > 0);
    if (!active.length) return win.setProgressBar(-1);
    const total = active.reduce((n, d) => n + d.total, 0);
    const got = active.reduce((n, d) => n + d.received, 0);
    win.setProgressBar(total ? got / total : 2);
  }

  /** G3: SHA-256 of a finished file, to compare with what the download site publishes. */
  async hash(id: string): Promise<string> {
    const d = this.list().find(x => x.id === id);
    if (!d || d.state !== 'completed' || !fs.existsSync(d.savePath)) return '';
    const h = createHash('sha256');
    for await (const chunk of fs.createReadStream(d.savePath)) h.update(chunk as Buffer);
    return h.digest('hex');
  }

  list(): DownloadInfo[] {
    return this.store.get();
  }

  activeCount(): number {
    return this.list().filter(d => d.state === 'progressing' || d.state === 'paused').length;
  }

  pause(id: string): void {
    this.throttled.delete(id);
    this.live.get(id)?.pause();
  }

  resume(id: string): void {
    const it = this.live.get(id);
    if (it) {
      if (it.canResume()) it.resume();
      return;
    }
    // Not live: an entry from before a restart (H3).
    const d = this.list().find(x => x.id === id);
    if (!d || !this.mainSession || !this.resumable(d)) return;
    const offset = fs.statSync(d.savePath).size;
    this.resuming.set(d.savePath, d.id);
    this.mainSession.createInterruptedDownload({
      path: d.savePath, urlChain: d.urlChain!, mimeType: d.mime, offset, length: d.total,
      lastModified: d.lastModified ?? "", eTag: d.etag ?? "", startTime: d.startTime ?? 0,
    });
  }

  cancel(id: string): void {
    this.live.get(id)?.cancel();
  }

  async open(id: string): Promise<void> {
    const d = this.list().find(x => x.id === id);
    if (d && d.state === 'completed' && fs.existsSync(d.savePath)) await shell.openPath(d.savePath);
  }

  showInFolder(id: string): void {
    const d = this.list().find(x => x.id === id);
    if (d && fs.existsSync(d.savePath)) shell.showItemInFolder(d.savePath);
  }

  remove(id: string): void {
    this.store.update(d => {
      const i = d.findIndex(x => x.id === id);
      if (i >= 0 && !this.live.has(id)) d.splice(i, 1);
    });
    this.emit('change');
  }

  clearFinished(): void {
    this.store.update(d => {
      for (let i = d.length - 1; i >= 0; i--) if (!this.live.has(d[i].id)) d.splice(i, 1);
    });
    this.emit('change');
  }

  async chooseDirectory(win: BrowserWindow | null): Promise<string | null> {
    const r = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0] ?? null;
  }

  flush(): void {
    this.store?.flush();
  }
}

export const downloads = new DownloadService();
