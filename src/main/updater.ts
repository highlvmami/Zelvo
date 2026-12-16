import { EventEmitter } from 'node:events';
import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { settings } from './settings-service';
import type { UpdateStatus } from '../shared/types';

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

  init(): void {
    if (process.env.PORTABLE_EXECUTABLE_DIR) {
      this.set({ state: 'dev', message: 'Portable copy: download new versions from the releases page.' });
      return;
    }
    if (!app.isPackaged) {
      this.set({ state: 'dev', message: 'Development build: updates are disabled.' });
      return;
    }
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
    if (settings.get<boolean>('updates.autoCheck')) setTimeout(() => this.check(), 3000);
  }

  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return this.status;
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      this.set({ state: 'error', message: String((e as Error)?.message ?? e).slice(0, 300) });
    }
    return this.status;
  }

  async download(): Promise<void> {
    if (app.isPackaged && this.status.state === 'available') await autoUpdater.downloadUpdate();
  }

  install(): void {
    if (this.status.state === 'downloaded') autoUpdater.quitAndInstall(true, true);
  }
}

export const updater = new Updater();
