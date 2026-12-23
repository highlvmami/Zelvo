import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { app, net } from 'electron';
import type { AppUpdater } from 'electron-updater';
import { settings } from './settings-service';
import type { UpdateStatus } from '../shared/types';

// Loading the update library takes a while, so it is left until the window is up.
let autoUpdater: AppUpdater;

/**
 * Self-update through GitHub Releases (public repository, no token needed).
 * Checks once on every start when enabled.
 */
class Updater extends EventEmitter {
  status: UpdateStatus = { state: 'idle' };

  private set(s: UpdateStatus): void {
    this.status = s;
    this.emit('status', s);
  }

  private static isWinPortable(): boolean {
    return process.platform === 'win32' && !!process.env.PORTABLE_EXECUTABLE_DIR;
  }

  init(): void {
    if (Updater.isWinPortable()) {
      // H3: the portable copy checks GitHub itself and downloads the new portable file next to the old one.
      if (settings.get<boolean>('updates.autoCheck')) setTimeout(() => void this.check(), 3000);
      return;
    }
    if (!app.isPackaged) {
      this.set({ state: 'dev', message: 'Development build: updates are disabled.' });
      return;
    }
    setTimeout(() => this.initLibrary(), 3000);
  }

  private initLibrary(): void {
    if (autoUpdater) return;
    autoUpdater = (require('electron-updater') as typeof import('electron-updater')).autoUpdater;
    autoUpdater.autoDownload = settings.get<boolean>('updates.autoDownload');
    autoUpdater.allowPrerelease = settings.get<boolean>('updates.prerelease');
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking' }));
    autoUpdater.on('update-available', i => this.set({ state: 'available', version: i.version }));
    autoUpdater.on('update-not-available', i => this.set({ state: 'not-available', version: i.version }));
    autoUpdater.on('download-progress', p => this.set({ state: 'downloading', percent: Math.round(p.percent), version: this.status.version }));
    autoUpdater.on('update-downloaded', i => this.set({ state: 'downloaded', version: i.version }));
    autoUpdater.on('error', err => this.set({ state: 'error', message: String(err?.message ?? err).slice(0, 300) }));
    settings.on('change', (key: string) => {
      if (key === 'updates.autoDownload') autoUpdater.autoDownload = settings.get<boolean>(key);
      if (key === 'updates.prerelease') autoUpdater.allowPrerelease = settings.get<boolean>(key);
    });
    if (settings.get<boolean>('updates.autoCheck')) void this.check();
  }

  private portableFile = '';
  private static REPO = 'https://github.com/highlvmami/Zelvo/releases';

  private static newer(a: string, b: string): boolean {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    return false;
  }

  private async checkPortable(): Promise<void> {
    this.set({ state: 'checking' });
    try {
      const res = await net.fetch(`${Updater.REPO}/latest/download/latest.yml`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const v = /^version:\s*([0-9.]+)/m.exec(await res.text())?.[1];
      if (!v) throw new Error('no version');
      this.set(Updater.newer(v, app.getVersion()) ? { state: 'available', version: v } : { state: 'not-available', version: v });
    } catch (e) {
      this.set({ state: 'error', message: String((e as Error)?.message ?? e).slice(0, 300) });
    }
  }

  private async downloadPortable(): Promise<void> {
    const v = this.status.version;
    const dir = process.env.PORTABLE_EXECUTABLE_DIR;
    if (!v || !dir || !/^[0-9.]+$/.test(v)) return;
    const target = path.join(dir, `Zelvo-Portable-${v}.exe`);
    try {
      const res = await net.fetch(`${Updater.REPO}/download/v${v}/Zelvo-Portable-${v}.exe`);
      if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
      const total = Number(res.headers.get('content-length')) || 0;
      const out = fs.createWriteStream(target + '.part');
      let got = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length;
        if (!out.write(value)) await new Promise(r => out.once('drain', r));
        if (total) this.set({ state: 'downloading', percent: Math.round((got / total) * 100), version: v });
      }
      await new Promise<void>((r, j) => out.end((e?: Error | null) => (e ? j(e) : r())));
      fs.renameSync(target + '.part', target);
      this.portableFile = target;
      this.set({ state: 'downloaded', version: v });
    } catch (e) {
      try { fs.rmSync(target + '.part', { force: true }); } catch { /* ignore */ }
      this.set({ state: 'error', message: String((e as Error)?.message ?? e).slice(0, 300) });
    }
  }

  async check(): Promise<UpdateStatus> {
    if (Updater.isWinPortable()) {
      await this.checkPortable();
      return this.status;
    }
    if (!app.isPackaged) return this.status;
    this.initLibrary();
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      this.set({ state: 'error', message: String((e as Error)?.message ?? e).slice(0, 300) });
    }
    return this.status;
  }

  async download(): Promise<void> {
    if (Updater.isWinPortable()) {
      if (this.status.state === 'available') await this.downloadPortable();
      return;
    }
    if (app.isPackaged && this.status.state === 'available') await autoUpdater.downloadUpdate();
  }

  install(): void {
    if (Updater.isWinPortable()) {
      // The new file starts from the same folder, so it finds the same data folder.
      if (this.status.state === 'downloaded' && this.portableFile && fs.existsSync(this.portableFile)) {
        // A few seconds later, once this copy has let go of the single-instance lock.
        spawn('cmd.exe', ['/c', `timeout /t 4 /nobreak >nul & start "" "${this.portableFile}"`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
        app.quit();
      }
      return;
    }
    if (this.status.state === 'downloaded') autoUpdater.quitAndInstall(true, true);
  }
}

export const updater = new Updater();
