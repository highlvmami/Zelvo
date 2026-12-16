import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, dialog, shell, type DownloadItem, type Session, BrowserWindow } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import type { DownloadInfo } from '../shared/types';

class DownloadService extends EventEmitter {
  private store!: JsonStore<DownloadInfo[]>;
  private live = new Map<string, DownloadItem>();
  private lastBytes = new Map<string, { t: number; b: number }>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'downloads.json'), () => []);
    // Anything still "in progress" from a previous run was interrupted.
    this.store.update(d => {
      for (const x of d) if (x.state === 'progressing' || x.state === 'paused') x.state = 'interrupted';
    });
  }

  attach(ses: Session): void {
    ses.on('will-download', (_e, item) => this.handle(item));
  }

  private uniquePath(dir: string, name: string): string {
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    let p = path.join(dir, name);
    for (let i = 1; fs.existsSync(p); i++) p = path.join(dir, `${base} (${i})${ext}`);
    return p;
  }

  private handle(item: DownloadItem): void {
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
      item.setSavePath(this.uniquePath(dir, name));
    }
    const info: DownloadInfo = {
      id, url: item.getURL(), filename: name, savePath: item.getSavePath(), received: 0,
      total: item.getTotalBytes(), state: 'progressing', startedAt: Date.now(), speed: 0, canResume: false,
    };
    this.live.set(id, item);
    this.store.update(d => d.unshift(info));
    this.emit('started', info);
    this.emit('change');

    item.on('updated', (_e, state) => {
      info.savePath = item.getSavePath();
      if (info.savePath) info.filename = path.basename(info.savePath);
      info.received = item.getReceivedBytes();
      info.total = item.getTotalBytes();
      info.state = state === 'interrupted' ? 'interrupted' : item.isPaused() ? 'paused' : 'progressing';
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
      this.store.update(() => {});
      this.emit('change');
      this.emit('done', info);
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

  list(): DownloadInfo[] {
    return this.store.get();
  }

  activeCount(): number {
    return this.list().filter(d => d.state === 'progressing' || d.state === 'paused').length;
  }

  pause(id: string): void {
    this.live.get(id)?.pause();
  }

  resume(id: string): void {
    const it = this.live.get(id);
    if (it?.canResume()) it.resume();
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
