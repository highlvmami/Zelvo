import { apps } from './apps';
import { initTaskbar, taskAction } from './taskbar';
import { applyProxies, userSessions } from './spaces';
import { openGate } from './gate';
import { extras } from './extras';
import { applyPendingReset } from './reset';
import { clipHistory } from './cliphistory';
import { badges } from './badges';
import { themes } from './themes';
import { todos, previousSession } from './todos';
import { splitList } from '../shared/search';
import { searches } from './searches';
import { readingList } from './readinglist';
import { initLogin } from './prompts';
import { safety } from './safety';
import { initPasswords } from './passwords';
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
import { fulltext } from './fulltext';
import { permissions } from './permissions';
import { adblock } from './adblock';
import { lock } from './lock';
import { notes } from './notes';
import { stats } from './stats';
import { PRIVATE_PARTITION } from './tabs';
import { createBrowserWindow, windows, current, onWindowCreated, type BrowserWindowContext } from './window';
import { registerIpc } from './ipc';
import { JsonStore } from './store';
import { NEWTAB_URL } from './tabs';
import { sessions } from './sessions';
import { tiles } from './tiles';
import { selectProfileFromArgs } from './profiles';
import { lifecycle } from './lifecycle';
import { initCrashLog, markCleanExit } from './crashlog';
import { keymap } from './keymap';
import { menuUse } from './menuuse';
import { sitePrefs } from './siteprefs';
import { elementHider } from './elementhider';
import { watcher } from './watcher';
import { boards } from './board';
import { recorder } from './recorder';
import { extensions } from './extensions';
import { offline } from './offline';
import { stickies } from './stickies';
import { highlights } from './highlights';
import { pdf } from './pdf';
import { vault } from './vault';
import { rss } from './rss';
import { timers } from './timers';

type SessionItem = { url: string; title?: string; pinned?: boolean; group?: string };

const DNS_SERVERS: Record<string, string> = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',
  google: 'https://dns.google/dns-query',
};

function applyDns(): void {
  const url = DNS_SERVERS[settings.get<string>('privacy.dns')];
  app.configureHostResolver(url ? { secureDnsMode: 'secure', secureDnsServers: [url] } : { secureDnsMode: 'automatic', secureDnsServers: [] });
}

// ---- process-level setup (must run before "ready") ---------------------------
app.setAppUserModelId('io.github.highlvmami.zelvo');
app.enableSandbox();
registerSchemes();
selectProfileFromArgs(process.argv);
app.userAgentFallback = cleanUserAgent(app.userAgentFallback);

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

applyPendingReset();
settings.init();
if (!settings.get<boolean>('advanced.hardwareAcceleration')) app.disableHardwareAcceleration();
if (!settings.get<boolean>('advanced.smoothScrolling')) app.commandLine.appendSwitch('disable-smooth-scrolling');
if (settings.get<boolean>('advanced.middleScroll')) app.commandLine.appendSwitch('enable-blink-features', 'MiddleClickAutoscroll');

function urlsFromArgv(argv: string[]): string[] {
  return argv.slice(1).filter(a => /^(https?|file):/i.test(a) || /^zelvo:\/\/(newtab|settings|history|bookmarks|downloads|notes|tasks|stats|sessions|watch|board|macros|transfer|games|reading|whatsnew|picker|convert|share|annotate|passwords|kit|offline|rss|timers|cite|cards|shortcuts|pdftools)\//.test(a) || (/\.(html?|pdf|svg|png|jpe?g|gif|webp)$/i.test(a) && fs.existsSync(a)))
    .map(a => (/^(https?|file|zelvo):/i.test(a) ? a : 'file:///' + path.resolve(a).replace(/\\/g, '/')));
}

let sessionStore: JsonStore<{ urls: string[]; tabs?: SessionItem[]; savedAt: number }> | null = null;

function restoreItems(): SessionItem[] {
  if (urlsFromArgv(process.argv).length || settings.get<string>('general.startup') !== 'restore') return [];
  const d = sessionStore?.get();
  return d?.tabs?.length ? d.tabs : (d?.urls ?? []).map(url => ({ url }));
}

function startupUrls(): string[] {
  const fromArgs = urlsFromArgv(process.argv);
  if (fromArgs.length) return fromArgs;
  if (firstRun) return ['zelvo://welcome/'];
  const mode = settings.get<string>('general.startup');
  if (mode === 'restore' && restoreItems().length) return [];
  if (mode === 'homepage') return [settings.get<string>('general.homepage') || NEWTAB_URL];
  return [NEWTAB_URL];
}

/** Shows a normal window; only app windows may be open. With no addresses it opens as Zelvo itself would. */
function toBrowser(urls: string[]): BrowserWindowContext {
  const c = current();
  if (!c) return createBrowserWindow(urls.length ? urls : startupUrls(), urls.length ? [] : restoreItems());
  if (c.win.isMinimized()) c.win.restore();
  if (c.win.isVisible()) c.win.focus();
  urls.forEach(u => c.tabs.create(u));
  return c;
}

app.on('second-instance', (_e, argv) => {
  if (!booted) return; // the start password comes first
  const id = apps.idFromArgv(argv);
  if (id) return apps.launch(id);
  const action = taskAction(argv);
  const open = !!current();
  const c = toBrowser(urlsFromArgv(argv));
  if (open && action) c.runAction(action);
  else if (open && !urlsFromArgv(argv).length) c.tabs.create(NEWTAB_URL);
  else if (action && action !== 'window.new') whenReady(c, action);
});

/** Runs an action in a window that is still opening, after its first tabs. */
function whenReady(c: BrowserWindowContext, action: string): void {
  if (action === 'tab.new' && startupUrls().includes(NEWTAB_URL)) return; // it opens with one
  c.win.webContents.once('did-finish-load', () => c.runAction(action));
}

/** False while the start password is awaited: there is nothing loaded to save. */
let booted = false;
let quitting = false;

let wasUnclean = false;
let firstRun = false;

app.whenReady().then(async () => {
  lock.init();
  // Sealed data: nothing is read before the password.
  const closeGate = lock.encrypted() ? await openGate() : null;
  booted = true;
  wasUnclean = initCrashLog();
  // Decided before any service writes its file: a profile with no data at all is a first run.
  firstRun = !['welcome.done', 'settings.json', 'history.json'].some(f => fs.existsSync(path.join(app.getPath('userData'), f)));
  if (firstRun) fs.writeFileSync(path.join(app.getPath('userData'), 'welcome.done'), '');
  history.init();
  bookmarks.init();
  downloads.init();
  sessions.init();
  todos.init();
  themes.init();
  clipHistory.init();
  badges.init();
  tiles.init();
  apps.init();
  readingList.init();
  searches.init();
  fulltext.init();
  permissions.init();
  adblock.init();
  extras.init();
  notes.init();
  stats.init();
  keymap.init();
  menuUse.init();
  sitePrefs.init();
  elementHider.init();
  watcher.init();
  boards.init();
  recorder.init();
  extensions.init();
  offline.init();
  stickies.init();
  highlights.init();
  safety.init();
  initPasswords();
  initLogin();
  vault.init();
  applyDns();
  settings.on('change', (key: string) => {
    if (key === 'privacy.dns' || key === '*') applyDns();
  });
  rss.init();
  timers.init();
  sessionStore = new JsonStore(path.join(app.getPath('userData'), 'session.json'), () => ({ urls: [], savedAt: 0 }), 1000);

  setupSession(session.defaultSession);
  setupSession(session.fromPartition(PRIVATE_PARTITION), { ephemeral: true });
  const proxies = () => applyProxies([PRIVATE_PARTITION, 'zelvo-watch']);
  // Before the first page, so that nothing goes out around the proxy.
  if (settings.get('privacy.proxyMode') !== 'system') await proxies();
  settings.on('change', (key: string) => {
    if (key.startsWith('privacy.proxy') || key === '*') void proxies();
  });
  // After a crash, offer the tabs from last time (unless they are being restored anyway).
  const crashed = wasUnclean && !restoreItems().length && !urlsFromArgv(process.argv).length ? (sessionStore.get().tabs ?? []) : [];
  // N3: the new tab page can reopen them later.
  if (!restoreItems().length) previousSession.tabs = (sessionStore.get().tabs ?? []).filter(t => /^(https?|file):/.test(t.url));
  registerIpc();
  onWindowCreated(watchWindow);
  apps.toBrowser = toBrowser;
  apps.onLastClosed = () => {
    if (!windows.length) app.quit();
  };
  initTaskbar();
  const appId = apps.idFromArgv(process.argv);
  if (appId) apps.launch(appId);
  else createBrowserWindow(startupUrls(), restoreItems(), crashed.filter(t => /^(https?|file):/.test(t.url)));
  const action = taskAction(process.argv);
  if (!appId && action && action !== 'window.new') whenReady(current()!, action);
  closeGate?.();
  lock.started();
  updater.init();

  // Save the open tabs continuously so the session can be restored (also after a crash).
  setInterval(() => !quitting && saveSession(), 5000);
});

/** Tabs of every window; after a restart they all open in one. */
function saveSession(): void {
  if (!windows.length) return;
  const clearTabs = settings.get<boolean>('privacy.clearOnExit') && settings.get<boolean>('privacy.clearSession') && quitting;
  sessionStore?.set(clearTabs ? { urls: [], tabs: [], savedAt: Date.now() } : { urls: windows.flatMap(c => c.tabs.urls()), tabs: windows.flatMap(c => c.tabs.sessionData()), savedAt: Date.now() });
}

function watchWindow({ win, tabs }: BrowserWindowContext): void {
  win.on('close', e => {
    if (settings.get<boolean>('general.confirmCloseWindow') && tabs.count() > 1) {
      const tr = settings.get('general.language') === 'tr';
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        buttons: tr ? ['Kapat', 'Vazgeç'] : ['Close', 'Cancel'],
        defaultId: 0,
        cancelId: 1,
        message: tr ? `${tabs.count()} sekme açık. Pencere kapatılsın mı?` : `${tabs.count()} tabs are open. Close this window?`,
      });
      if (choice === 1) {
        quitting = false;
        return e.preventDefault();
      }
    }
    // Closing the last window ends the app, so its tabs are the session to keep.
    if (windows.length === 1 && !quitting) {
      quitting = !apps.openCount(); // app windows keep Zelvo running
      saveSession();
    }
  });
  win.on('closed', () => {
    if (!windows.some(c => c.win !== win) && !apps.openCount()) app.quit(); // a background check may still have a hidden window open
  });
}

app.on('before-quit', () => {
  if (quitting) return;
  saveSession();
  quitting = true;
  saveSession();
});

app.on('window-all-closed', () => app.quit());

function flushAll(): void {
  if (!booted) return;
  settings.flush();
  history.flush();
  bookmarks.flush();
  downloads.flush();
  sessions.flush();
  todos.flush();
  themes.flush();
  badges.flush();
  tiles.flush();
  apps.flush();
  readingList.flush();
  searches.flush();
  fulltext.flush();
  permissions.flush();
  notes.flush();
  stats.flush();
  keymap.flush();
  menuUse.flush();
  sitePrefs.flush();
  elementHider.flush();
  watcher.flush();
  boards.flush();
  recorder.flush();
  extensions.flush();
  offline.flush();
  stickies.flush();
  highlights.flush();
  pdf.flush();
  rss.flush();
  timers.flush();
  sessionStore?.flush();
}
lifecycle.flushAll = flushAll;

app.on('before-quit', () => {
  if (!booted) return;
  downloads.pauseAllForExit();
  flushAll();
});
app.on('quit', () => booted && markCleanExit());

// D3: clear selected browsing data when Zelvo exits.
let cleared = false;
app.on('will-quit', e => {
  if (!booted) return;
  const sites = splitList(settings.get('privacy.clearSites'));
  const all = settings.get<boolean>('privacy.clearOnExit');
  if (cleared || (!all && !sites.length)) return;
  e.preventDefault();
  cleared = true;
  const jobs: Promise<unknown>[] = [];
  // E4: only the listed sites.
  for (const ses of userSessions()) for (const host of sites) {
    for (const o of [`https://${host}`, `https://www.${host}`, `http://${host}`]) jobs.push(ses.clearStorageData({ origin: o }));
    jobs.push(ses.cookies.get({}).then(list => Promise.all(list.filter(c => (c.domain ?? '').replace(/^\./, '') === host || (c.domain ?? '').replace(/^\./, '').endsWith('.' + host)).map(c => ses.cookies.remove(`http${c.secure ? 's' : ''}://${(c.domain ?? '').replace(/^\./, '')}${c.path ?? '/'}`, c.name)))));
  }
  if (all && settings.get<boolean>('privacy.clearHistory')) {
    history.clear();
    fulltext.clear();
    stats.clear();
  }
  if (all && settings.get<boolean>('privacy.clearDownloads')) downloads.clearFinished();
  if (all && settings.get<boolean>('privacy.clearCookies')) for (const ses of userSessions()) jobs.push(ses.clearStorageData(), ses.clearAuthCache());
  if (all && settings.get<boolean>('privacy.clearCache')) for (const ses of userSessions()) jobs.push(ses.clearCache(), ses.clearCodeCaches({}));
  history.flush();
  fulltext.flush();
  downloads.flush();
  Promise.allSettled(jobs).finally(() => app.quit());
  setTimeout(() => app.exit(0), 5000).unref();
});

// Electron security recommendation: refuse to create any additional BrowserWindow from pages.
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

export { BrowserWindow };
