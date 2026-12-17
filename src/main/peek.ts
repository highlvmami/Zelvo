import crypto from 'node:crypto';
import { BrowserWindow, type WebContents } from 'electron';
import { settings } from './settings-service';

// S5: Alt+click on a link opens it in a small preview window.
const WORLD = 1019;
const TOKEN = 'zpeek' + crypto.randomBytes(12).toString('hex');
const hooked = new WeakMap<WebContents, (url: string) => void>();

/** Listens for Alt+click in an isolated world the page's own scripts cannot reach. */
export function installPeek(wc: WebContents, open: (url: string) => void): void {
  if (!settings.get<boolean>('tabs.peek') || !/^(https?|file):/.test(wc.getURL())) return;
  if (!hooked.has(wc)) {
    wc.on('console-message', e => {
      const msg = String((e as { message?: string }).message ?? '');
      if (msg.startsWith(TOKEN + ':')) hooked.get(wc)?.(msg.slice(TOKEN.length + 1));
    });
  }
  hooked.set(wc, open);
  const code = `if (!window.__zpeek) { window.__zpeek = 1; addEventListener('click', e => {
    const a = e.altKey && e.isTrusted && e.target.closest && e.target.closest('a[href]');
    if (!a || !/^https?:/.test(a.href)) return;
    e.preventDefault(); e.stopImmediatePropagation(); console.debug('${TOKEN}:' + a.href);
  }, true); }`;
  wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => {});
}

/** Esc closes the preview, Ctrl+Enter turns it into a tab. */
export function openPeek(parent: BrowserWindow, url: string, partition: string | undefined, openTab: (url: string) => void, hidden: boolean): void {
  if (!/^https?:/.test(url)) return;
  const b = parent.getBounds();
  const win = new BrowserWindow({
    parent,
    width: Math.round(b.width * 0.6),
    height: Math.round(b.height * 0.7),
    x: Math.round(b.x + b.width * 0.2),
    y: Math.round(b.y + b.height * 0.15),
    show: false,
    autoHideMenuBar: true,
    minimizable: false,
    title: url,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, ...(partition ? { partition } : {}) },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(d => {
    openTab(d.url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, to) => {
    if (!/^https?:/.test(to)) e.preventDefault();
  });
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'Escape') {
      e.preventDefault();
      win.close();
    } else if (input.key === 'Enter' && input.control) {
      e.preventDefault();
      openTab(wc.getURL());
      win.close();
    }
  });
  wc.on('page-title-updated', (e, title) => {
    e.preventDefault();
    win.setTitle(`${title} — Esc: kapat, Ctrl+Enter: sekmede aç`);
  });
  win.once('ready-to-show', () => {
    if (!hidden) win.show();
  });
  wc.loadURL(url).catch(() => {});
}
