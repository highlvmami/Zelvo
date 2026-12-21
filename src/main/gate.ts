import path from 'node:path';
import { app, BrowserWindow, ipcMain, nativeTheme } from 'electron';
import { lock } from './lock';
import { settings } from './settings-service';
import { askReset } from './reset';

/**
 * B1: with sealed data nothing can be read before the password, so it is asked in a small window of its own
 * and the browser starts only after it. Resolves, with a function that closes the window, once the key is in place.
 */
export function openGate(): Promise<() => void> {
  const hidden = !app.isPackaged && process.env.ZELVO_HIDDEN === '1';
  const theme = settings.get<string>('appearance.theme');
  if (theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme;
  const win = new BrowserWindow({
    width: 460, height: 470, resizable: false, maximizable: false, fullscreenable: false, show: false, title: 'Zelvo', autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#14161c' : '#f4f6fb',
    webPreferences: { preload: path.join(app.getAppPath(), 'dist', 'preload', 'gate.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.removeMenu();
  win.once('ready-to-show', () => {
    if (!hidden) win.show();
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  app.on('second-instance', () => {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  return new Promise(resolve => {
    const handle = (method: string, fn: (text: string) => unknown) => ipcMain.handle('gate:' + method, (e, text: unknown) => {
      if (win.isDestroyed() || e.sender !== win.webContents || e.senderFrame !== e.sender.mainFrame) throw new Error('forbidden');
      return fn(typeof text === 'string' ? text.slice(0, 1000) : '');
    });
    const answer = (r: { ok: boolean; wait?: number }) => {
      if (r.ok) setImmediate(() => {
        for (const m of ['lang', 'open', 'recover', 'reset']) ipcMain.removeHandler('gate:' + m);
        // Closed only once the browser window exists, or the app would end with its last window.
        resolve(() => {
          if (!win.isDestroyed()) win.destroy();
        });
      });
      return r;
    };
    handle('lang', () => (settings.get('general.language') === 'en' ? 'en' : 'tr'));
    handle('open', pw => answer(lock.openData(pw)));
    handle('recover', code => answer(lock.recoverData(code)));
    handle('reset', () => askReset(win));
    void win.loadFile(path.join(app.getAppPath(), 'dist', 'pages', 'gate.html'));
  });
}
