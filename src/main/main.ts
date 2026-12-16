import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, dialog, session } from 'electron';
import { registerSchemes } from './protocol';
import { settings } from './settings-service';
import { history } from './history';
import { bookmarks } from './bookmarks';
import { downloads } from './downloads';
import { updater } from './updater';
import { setupSession, cleanUserAgent } from './session-setup';
import { createBrowserWindow, type BrowserWindowContext } from './window';
import { registerIpc } from './ipc';
import { JsonStore } from './store';
import { NEWTAB_URL } from './tabs';
import { sessions } from './sessions';
import { tiles } from './tiles';

type SessionItem = { url: string; title?: string; pinned?: boolean; group?: string };

// ---- process-level setup (must run before "ready") ---------------------------
app.setAppUserModelId('io.github.highlvmami.zelvo');
app.enableSandbox();
registerSchemes();
app.userAgentFallback = cleanUserAgent(app.userAgentFallback);

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

settings.init();
if (!settings.get<boolean>('advanced.hardwareAcceleration')) app.disableHardwareAcceleration();
if (!settings.get<boolean>('advanced.smoothScrolling')) app.commandLine.appendSwitch('disable-smooth-scrolling');

function urlsFromArgv(argv: string[]): string[] {
  return argv.slice(1).filter(a => /^(https?|file):/i.test(a) || /^zelvo:\/\/(newtab|settings|history|bookmarks|downloads)\//.test(a) || (/\.(html?|pdf|svg|png|jpe?g|gif|webp)$/i.test(a) && fs.existsSync(a)))
    .map(a => (/^(https?|file|zelvo):/i.test(a) ? a : 'file:///' + path.resolve(a).replace(/\\/g, '/')));
}

let ctx: BrowserWindowContext | null = null;
let sessionStore: JsonStore<{ urls: string[]; tabs?: SessionItem[]; savedAt: number }> | null = null;

function restoreItems(): SessionItem[] {
  if (urlsFromArgv(process.argv).length || settings.get<string>('general.startup') !== 'restore') return [];
  const d = sessionStore?.get();
  return d?.tabs?.length ? d.tabs : (d?.urls ?? []).map(url => ({ url }));
}

function startupUrls(): string[] {
  const fromArgs = urlsFromArgv(process.argv);
  if (fromArgs.length) return fromArgs;
  const mode = settings.get<string>('general.startup');
  if (mode === 'restore' && restoreItems().length) return [];
  if (mode === 'homepage') return [settings.get<string>('general.homepage') || NEWTAB_URL];
  return [NEWTAB_URL];
}

app.on('second-instance', (_e, argv) => {
  if (!ctx) return;
  const { win, tabs } = ctx;
  if (win.isMinimized()) win.restore();
  win.focus();
  const urls = urlsFromArgv(argv);
  if (urls.length) urls.forEach(u => tabs.create(u));
  else tabs.create(NEWTAB_URL);
});

app.whenReady().then(() => {
  history.init();
  bookmarks.init();
  downloads.init();
  sessions.init();
  tiles.init();
  sessionStore = new JsonStore(path.join(app.getPath('userData'), 'session.json'), () => ({ urls: [], savedAt: 0 }), 1000);

  setupSession(session.defaultSession);
  ctx = createBrowserWindow(startupUrls(), restoreItems());
  registerIpc(ctx);
  updater.init();

  const { win, tabs } = ctx;
  // Save the open tabs continuously so the session can be restored (also after a crash).
  const saveSession = () => sessionStore?.set({ urls: tabs.urls(), tabs: tabs.sessionData(), savedAt: Date.now() });
  const timer = setInterval(saveSession, 5000);

  win.on('close', e => {
    if (settings.get<boolean>('general.confirmCloseWindow') && tabs.count() > 1) {
      const tr = settings.get('general.language') === 'tr';
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        buttons: tr ? ['Kapat', 'Vazgeç'] : ['Close', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        message: tr ? `${tabs.count()} sekme açık. Zelvo kapatılsın mı?` : `${tabs.count()} tabs are open. Close Zelvo?`,
      });
      if (choice === 1) return e.preventDefault();
    }
    saveSession();
    clearInterval(timer);
  });
  win.on('closed', () => {
    ctx = null;
  });
});

app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => {
  settings.flush();
  history.flush();
  bookmarks.flush();
  downloads.flush();
  sessions.flush();
  tiles.flush();
  sessionStore?.flush();
});

// Electron security recommendation: refuse to create any additional BrowserWindow from pages.
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

export { BrowserWindow };
