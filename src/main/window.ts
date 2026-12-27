import { apps } from './apps';
import os from 'node:os';
import { reportUrl } from '../shared/report';
import { extras } from './extras';
import { badges } from './badges';
import { BADGES } from '../shared/badges';
import { askPassword } from './prompts';
import { searches } from './searches';
import fs from 'node:fs';
import path from 'node:path';
import { adblock } from './adblock';
import { SET_KEYS, filtersFromSettings, onlySite, searchAgain, splitList } from '../shared/search';
import { lock } from './lock';
import { PanelManager } from './panel';
import { focus } from './focus';
import { stats } from './stats';
import { captureFull, captureVisible, extractArticle, putHandoff, qrSvg } from './pagetools';
import { dialog, app, BrowserWindow, Menu, nativeTheme, screen, type WebContents, session } from 'electron';
import { JsonStore } from './store';
import { Popup, escHtml } from './popup';
import { openPeek } from './peek';
import { autoScroll, unlockSelection, magnifier, cinema, videoSpeed, volumeBoost } from './pagetweaks';
import { tableTool } from './tabletool';
import { markResults } from './resultmarks';
import { styleExtras, linkStatus, rightWheel } from './pageextras';
import { readingList } from './readinglist';
import { versionChanged } from './whatsnew';
import { fillForm } from './forms';
import { mediaFrame, mediaLoop, videoRect } from './media';
import { TabManager, NEWTAB_URL, PRELOAD_INTERNAL, PRIVATE_PARTITION } from './tabs';
import { ShortcutMap } from './shortcuts';
import { keymap } from './keymap';
import { installGestures } from './gestures';
import { elementHider } from './elementhider';
import { watcher } from './watcher';
import { recorder } from './recorder';
import { timers } from './timers';
import { offline } from './offline';
import { stickies } from './stickies';
import { vault } from './vault';
import { pdf } from './pdf';
import * as annotate from './annotate';
import { pathToFileURL } from 'node:url';
import { settings } from './settings-service';
import { bookmarks } from './bookmarks';
import { downloads } from './downloads';
import { updater } from './updater';
import { applyForcedDark, resetForcedDark } from './appearance';

interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized: boolean;
}

export interface BrowserWindowContext {
  panel: PanelManager;
  win: BrowserWindow;
  tabs: TabManager;
  runAction: (action: string) => void;
  /** Moves a tab, with its page as it is, into a new window. */
  moveToWindow: (tabId: number | number[]) => void;
  popup: Popup;
}

/** Open windows. The last focused one is at the end. */
export const windows: BrowserWindowContext[] = [];
/** B3: tabs of windows that were closed while another window stayed open, newest last. */
const closedWindows: string[][] = [];
export const current = (): BrowserWindowContext | undefined => windows[windows.length - 1];
let onCreated: (c: BrowserWindowContext) => void = () => {};
export const onWindowCreated = (fn: (c: BrowserWindowContext) => void): void => void (onCreated = fn);

/** Hooks that exist once for the whole app. */
let wired = false;
function wireGlobals(): void {
  if (wired) return;
  wired = true;
  adblock.onBlocked = (id, host) => {
    for (const c of windows) c.tabs.countBlocked(id, host);
    stats.blocked();
  };
  pdf.init(() => {
    const t = current()?.tabs.active();
    return t && !t.state.private && !t.state.sleeping ? current()!.tabs.activeContents() : undefined;
  });
  badges.on('earned', (ids: string[]) => {
    const tr = settings.get('general.language') !== 'en';
    const names = BADGES.filter(b => ids.includes(b.id)).map(b => (tr ? b.tr : b.en)).join(', ');
    current()?.win.webContents.send('ui:toast', tr ? `Yeni rozet: ${names} 🎉` : `New badge: ${names} 🎉`);
  });
  timers.onRing = text => current()?.win.webContents.send('ui:toast', { text, sticky: true });
  watcher.onOpen = () => {
    const c = current();
    if (!c) return;
    if (c.win.isMinimized()) c.win.restore();
    c.win.focus();
    c.tabs.openInternal('watch');
  };
}

const shortcuts = new ShortcutMap(keymap.shortcuts());
keymap.on('change', () => shortcuts.load(keymap.shortcuts()));
/** Pages that are recording a new shortcut get raw keys. */
export const recordingKeys = new Set<number>();

function titleBarColors(priv = false): { color: string; symbolColor: string; height: number } {
  const dark = priv || nativeTheme.shouldUseDarkColors;
  const own = !priv && settings.get<boolean>('appearance.customColors') ? settings.get<string>('appearance.colorText') : '';
  return { color: '#00000000', symbolColor: own || (dark ? '#E5E7EB' : '#1F2937'), height: Math.round(((settings.get<number>('appearance.tabHeight') || 40) - (settings.get<boolean>('appearance.compact') ? 6 : 0)) * (settings.get<number>('appearance.uiScale') || 100) / 100) };
}

export function createBrowserWindow(initialUrls: string[], restore?: { url: string; pinned?: boolean; group?: string }[], crashed: { url: string; pinned?: boolean; group?: string }[] = [], extra: { adopt?: Parameters<TabManager['adopt']>[0][]; guest?: boolean } = {}): BrowserWindowContext {
  wireGlobals();
  const offs: (() => void)[] = [];
  const listen = (emitter: NodeJS.EventEmitter, event: string, fn: (...a: any[]) => void) => {
    emitter.on(event, fn);
    offs.push(() => void emitter.removeListener(event, fn));
  };
  const second = windows.length > 0;
  const stateStore = new JsonStore<WindowState>(path.join(app.getPath('userData'), 'window-state.json'), () => ({ width: 1280, height: 820, maximized: false }));
  const st = stateStore.get();
  const visible = st.x !== undefined && st.y !== undefined && screen.getAllDisplays().some(d => {
    const b = d.workArea;
    return st.x! >= b.x - 50 && st.y! >= b.y - 50 && st.x! < b.x + b.width && st.y! < b.y + b.height;
  });

  const win = new BrowserWindow({
    width: st.width,
    height: st.height,
    x: visible ? st.x! + (second ? 32 * windows.length : 0) : undefined,
    y: visible ? st.y! + (second ? 32 * windows.length : 0) : undefined,
    minWidth: 480,
    minHeight: 360,
    show: false,
    title: 'Zelvo',
    icon: path.join(app.getAppPath(), 'assets', 'logo', 'zelvo-256.png'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#16181D' : '#F3F4F6',
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBarColors(),
    webPreferences: {
      preload: path.join(app.getAppPath(), 'dist', 'preload', 'ui.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  // Development only: automated checks run without ever putting a window on screen.
  const hidden = !app.isPackaged && process.env.ZELVO_HIDDEN === '1';
  if (st.maximized && !hidden && !second) win.maximize();

  const saveState = () => {
    if (win.isDestroyed() || win.isMinimized()) return;
    const maximized = win.isMaximized();
    const b = maximized ? stateStore.get() : { ...win.getBounds(), maximized };
    stateStore.set({ width: b.width, height: b.height, x: b.x, y: b.y, maximized });
  };
  win.on('resize', saveState);
  win.on('move', saveState);
  win.on('close', () => {
    stateStore.flush();
    const urls = tabs.urls();
    if (windows.length > 1 && !tabs.guest && urls.length) closedWindows.push(urls.slice(0, 60));
    if (closedWindows.length > 5) closedWindows.shift();
  });

  const ui = win.webContents;
  const send = (channel: string, ...args: unknown[]) => {
    if (!ui.isDestroyed()) ui.send(channel, ...args);
  };

  const popup = new Popup(win);
  offs.push(() => popup.destroy());
  // T4: Windows draws the material behind a see-through UI page.
  const applyGlass = () => {
    const glass = settings.get<'off' | 'mica' | 'acrylic'>('appearance.glass');
    try {
      win.setBackgroundColor(glass === 'off' ? (nativeTheme.shouldUseDarkColors ? '#16181D' : '#F3F4F6') : '#00000000');
      win.setBackgroundMaterial(glass === 'off' ? 'none' : glass);
    } catch {
      /* older Windows */
    }
  };
  if (settings.get('appearance.glass') !== 'off') applyGlass();
  listen(settings, 'change', (key: string) => {
    if (key === 'appearance.glass' || key === '*') applyGlass();
  });
  let privateFront = false;
  let frontTab = -1;
  const tabs = new TabManager(win, PRELOAD_INTERNAL(app.getAppPath()), () => {
    send('ui:tabs', tabs.snapshot());
    const front = tabs.active()?.id ?? -1;
    if (front !== frontTab && popup.kind !== 'switcher') popup.hide();
    frontTab = front;
    const priv = !!tabs.active()?.state.private;
    if (priv === privateFront) return;
    privateFront = priv;
    try {
      win.setTitleBarOverlay(titleBarColors(priv));
    } catch {
      /* not supported */
    }
  });

  stats.track(win, () => {
    const t = tabs.active();
    return t ? { url: t.state.url, private: t.state.private } : null;
  });
  const panel = new PanelManager(win, PRELOAD_INTERNAL(app.getAppPath()), {
    relayout: () => tabs.layout(),
    openTab: url => tabs.create(url, { afterId: tabs.active()?.id }),
    wire: wc => tabs.onContentsCreated?.(wc),
  });
  tabs.panelProvider = () => (settings.get<boolean>('panel.enabled') ? panel.visible() : null);
  listen(settings, 'change', (key: string) => {
    if (key.startsWith('panel.')) panel.prune();
  });
  const tr = () => settings.get('general.language') !== 'en';
  const toast = (msg: string) => send('ui:toast', msg);
  const shot = async (full: boolean) => {
    const t = tabs.active();
    const wc = tabs.activeContents();
    if (!t || !wc || t.state.sleeping) return;
    const s = full ? await captureFull(wc) : await captureVisible(wc);
    tabs.create('zelvo://shot/?id=' + putHandoff(s), { afterId: t.id });
  };
  const reader = async () => {
    const t = tabs.active();
    const wc = tabs.activeContents();
    if (!t || !wc) return;
    if (t.state.url.startsWith('zelvo://reader')) return wc.navigationHistory.goBack();
    const a = await extractArticle(wc);
    if (!a) return toast(tr() ? 'Bu sayfada okunacak bir makale bulunamadı.' : 'No article found on this page.');
    tabs.navigate('zelvo://reader/?' + new URLSearchParams({ id: putHandoff(a), url: a.url }));
  };
  const qr = async () => {
    const url = tabs.active()?.state.url ?? '';
    if (!/^https?:/.test(url)) return toast(tr() ? 'Yalnızca web sayfaları telefona gönderilebilir.' : 'Only web pages can be sent to a phone.');
    send('ui:qr', { url, svg: await qrSvg(url), title: tabs.active()?.state.title ?? '' });
  };
  tabs.onAction = a => runAction(a);
  const table = async (wc: Electron.WebContents, at?: { x: number; y: number }) => {
    const r = await extras.saveTable(win, wc, at);
    if (r !== 'cancel') toast(r === 'saved' ? (tr() ? 'Tablo kaydedildi.' : 'Table saved.') : (tr() ? 'Bu sayfada tablo bulunamadı.' : 'No table on this page.'));
  };
  const filterTable = async (wc: Electron.WebContents, at?: { x: number; y: number }) => {
    if ((await tableTool(wc, tr(), at)) === 'none') toast(tr() ? 'Bu sayfada tablo bulunamadı.' : 'No table on this page.');
  };
  tabs.onTable = (wc, at, save) => void (save ? table(wc, at) : filterTable(wc, at));
  tabs.onLimit = (max, blocked) => toast(blocked
    ? (tr() ? `Sekme sınırı (${max}) dolu; yeni sekme açılmadı.` : `Tab limit (${max}) reached; no new tab was opened.`)
    : (tr() ? `${max} sekme sınırını geçtin.` : `You are past the limit of ${max} tabs.`));
  listen(focus, 'change', st => send('ui:focus', st));
  win.webContents.on('did-finish-load', () => send('ui:focus', focus.state()));
  offs.push(lock.attach({ setLocked: on => tabs.setLocked(on), send: on => send('ui:lock', on) }));
  win.webContents.on('did-finish-load', () => send('ui:lock', lock.locked));

  let recording = false;
  const runAction = (action: string): void => {
    if (lock.locked && action !== 'app.quit' && action !== 'app.devtoolsUI') return;
    const wc = tabs.activeContents();
    switch (action) {
      case 'window.new': createBrowserWindow([NEWTAB_URL]); break;
      case 'window.guest':
        if (!settings.get<boolean>('tabs.private')) { toast(tr() ? 'Misafir penceresi için gizli sekmeler açık olmalı.' : 'Guest windows need private tabs to be turned on.'); break; }
        createBrowserWindow([NEWTAB_URL], undefined, [], { guest: true });
        break;
      case 'tab.record': {
        if (recording) { send('ui:record', 'stop'); break; }
        const t = tabs.active();
        if (!wc || !t || t.state.sleeping) break;
        win.webContents.session.setDisplayMediaRequestHandler((_req, cb) => cb({ video: wc.mainFrame, audio: wc.mainFrame }));
        recording = true;
        send('ui:record', 'start');
        break;
      }
      case 'tab.recordDone': recording = false; toast(tr() ? 'Kayıt kaydedildi.' : 'Recording saved.'); break;
      case 'tab.recordFail': recording = false; toast(tr() ? 'Bu sekme kaydedilemedi.' : 'This tab could not be recorded.'); break;
      case 'tab.toNewWindow': if (tabs.active()) moveToWindow(tabs.active()!.id); break;
      case 'tab.new': tabs.create(NEWTAB_URL, { private: false }); send('ui:focus-address'); break;
      case 'tab.newPrivate': if (settings.get<boolean>('tabs.private')) { tabs.create(NEWTAB_URL, { private: true }); send('ui:focus-address'); } break;
      case 'video.shot': {
        if (!wc) break;
        videoRect(wc).then(async r => {
          if (!r) return toast(tr() ? 'Bu sayfada görünen bir video yok.' : 'No visible video on this page.');
          const z = wc.getZoomFactor();
          const img = await wc.capturePage({ x: Math.round(r.x * z), y: Math.round(r.y * z), width: Math.round(r.width * z), height: Math.round(r.height * z) });
          tabs.create('zelvo://shot/?id=' + putHandoff({ data: img.toDataURL(), title: wc.getTitle(), url: wc.getURL() }), { afterId: tabs.active()?.id });
        });
        break;
      }
      case 'video.prevFrame': if (wc) mediaFrame(wc, -1); break;
      case 'video.nextFrame': if (wc) mediaFrame(wc, 1); break;
      case 'video.a': case 'video.b': case 'video.off': {
        if (!wc) break;
        mediaLoop(wc, action.slice(6) as 'a' | 'b' | 'off').then(r => toast(r === 'a' ? (tr() ? 'Başlangıç işaretlendi. Şimdi bitişi seç.' : 'Start marked. Now pick the end.')
          : r === 'loop' ? (tr() ? 'A-B tekrarı açık.' : 'A-B repeat is on.') : r === 'no-a' ? (tr() ? 'Önce başlangıcı işaretle.' : 'Mark the start first.')
          : r === 'off' ? (tr() ? 'Tekrar kapatıldı.' : 'Repeat is off.') : (tr() ? 'Video bulunamadı.' : 'No video found.')));
        break;
      }
      case 'open.clipboard': tabs.openInternal('clipboard'); break;
      case 'open.badges': tabs.openInternal('badges'); break;
      case 'tool.qr': {
        const t = tabs.active();
        if (!wc || !t || t.state.sleeping || !/^(https?|file):/.test(wc.getURL())) {
          tabs.create('zelvo://qr/', { afterId: t?.id });
          break;
        }
        captureVisible(wc).then(s => tabs.create('zelvo://qr/?id=' + putHandoff(s), { afterId: t.id })).catch(() => tabs.create('zelvo://qr/', { afterId: t.id }));
        break;
      }
      case 'tool.picker': {
        const t = tabs.active();
        if (!wc || !t || t.state.sleeping) break;
        captureVisible(wc).then(s => tabs.create('zelvo://picker/?id=' + putHandoff(s), { afterId: t.id })).catch(() => toast(tr() ? 'Sayfanın görüntüsü alınamadı.' : 'Could not capture the page.'));
        break;
      }
      case 'window.reopen': {
        const urls = closedWindows.pop();
        if (urls) createBrowserWindow(urls);
        else toast(tr() ? 'Geri açılacak pencere yok.' : 'No closed window to reopen.');
        break;
      }
      case 'search.modeNone': case 'search.modeLesson': case 'search.modeWork': {
        const m = action === 'search.modeNone' ? 'none' : action === 'search.modeLesson' ? 'lesson' : 'work';
        settings.set('search.mode', m);
        toast((tr() ? 'Arama modu: ' : 'Search mode: ') + (m === 'none' ? (tr() ? 'Genel' : 'General') : m === 'lesson' ? (tr() ? 'Okul' : 'School') : (tr() ? 'İş' : 'Work')));
        break;
      }
      case 'tabs.groupBySite': {
        const n = tabs.groupBySite();
        toast(n ? (tr() ? `${n} grup oluşturuldu.` : `${n} groups created.`) : (tr() ? 'Aynı siteden en az iki sekme yok.' : 'No site has two or more tabs.'));
        break;
      }
      case 'tabs.sortSite': tabs.sortTabs('site'); break;
      case 'tabs.sortTitle': tabs.sortTabs('title'); break;
      case 'rail.addPage': {
        const t = tabs.active();
        if (!t || !/^https?:/.test(t.state.url)) return toast(tr() ? 'Bu sayfa şeride eklenemez.' : 'This page cannot be added.');
        let list: { title: string; url: string }[] = [];
        try { list = JSON.parse(settings.get<string>('panel.railCustom') || '[]'); } catch { /* ignore */ }
        if (list.some(x => x.url === t.state.url)) return toast(tr() ? 'Zaten şeritte.' : 'Already on the strip.');
        if (list.length >= 10) return toast(tr() ? 'Şeritte en fazla 10 site olur.' : 'The strip holds up to 10 sites.');
        let title = t.state.title || t.state.url;
        try { title = (t.state.title || new URL(t.state.url).hostname).slice(0, 30); } catch { /* ignore */ }
        list.push({ title, url: t.state.url.slice(0, 300) });
        settings.set('panel.railCustom', JSON.stringify(list));
        toast(tr() ? 'Şeride eklendi.' : 'Added to the strip.');
        break;
      }
      case 'page.autoScroll': if (wc) void autoScroll(wc); break;
      case 'page.unlock': if (wc) unlockSelection(wc).then(ok => toast(ok ? (tr() ? 'Seçme ve kopyalama açıldı.' : 'Selecting and copying are allowed.') : (tr() ? 'Bu sayfada yapılamıyor.' : 'Not possible on this page.'))); break;
      case 'page.magnifier': if (wc) magnifier(wc).then(on => on && toast(tr() ? 'Büyüteç açık. Kapatmak için Esc.' : 'Magnifier on. Esc closes it.')); break;
      case 'page.cinema': if (wc) cinema(wc).then(r => r === 'none' && toast(tr() ? 'Bu sayfada video yok.' : 'No video on this page.')); break;
      case 'video.faster': case 'video.slower': case 'video.normal':
        if (wc) videoSpeed(wc, action === 'video.faster' ? 0.25 : action === 'video.slower' ? -0.25 : 0).then(r => toast(r ? `${tr() ? 'Hız' : 'Speed'}: ${r}x` : (tr() ? 'Video bulunamadı.' : 'No video found.')));
        break;
      case 'video.boost':
        if (wc) volumeBoost(wc).then(r => toast(r === 'cors' ? (tr() ? 'Bu sitede ses yükseltilemiyor.' : 'Volume cannot be boosted on this site.') : r ? `${tr() ? 'Ses' : 'Volume'}: %${r}` : (tr() ? 'Video bulunamadı.' : 'No video found.')));
        break;
      case 'tab.rename': if (tabs.active()) { ui.focus(); send('ui:tab-rename', tabs.active()!.id); } break;
      case 'tab.lock': {
        const t = tabs.active();
        if (!t) break;
        if (t.state.locked && lock.hasPassword() && settings.get<boolean>('tabs.lockPassword')) {
          // E3: opening a locked tab for closing needs the lock password.
          askPassword(wc ?? undefined, tr() ? 'Sekme kilidi' : 'Tab lock', tr() ? 'Kilidi açmak için Zelvo kilit parolasını gir.' : 'Enter the Zelvo lock password to unlock this tab.').then(pw => {
            if (pw !== null && lock.check(pw)) tabs.setMark(t.id, { locked: false });
            else if (pw !== null) toast(tr() ? 'Parola yanlış.' : 'Wrong password.');
          });
        } else tabs.setMark(t.id, { locked: !t.state.locked });
        break;
      }
      case 'tab.lockedNotice': toast(tr() ? 'Bu sekme kilitli. Kapatmak için önce kilidini aç.' : 'This tab is locked. Unlock it to close it.'); break;
      case 'app.panic':
        for (const c of windows) {
          c.tabs.allContents().forEach(x => x.setAudioMuted(true));
          c.win.minimize();
        }
        break;
      case 'reading.add': {
        const t = tabs.active();
        if (t) toast(readingList.add(t.state.url, t.state.title) ? (tr() ? 'Okuma listesine eklendi.' : 'Added to the reading list.') : (tr() ? 'Bu sayfa listede ya da eklenemiyor.' : 'Already listed, or it cannot be added.'));
        break;
      }
      case 'open.reading': tabs.openInternal('reading'); break;
      case 'open.whatsnew': tabs.openInternal('whatsnew'); break;
      case 'tab.search': ui.focus(); send('ui:command', 'tabs'); break;
      case 'ui.command': if (settings.get<boolean>('general.commandBar')) { ui.focus(); send('ui:command'); } break;
      case 'app.lock': extras.relock(); lock.lockNow(); break;
      case 'page.tableFilter': if (tabs.activeContents()) void filterTable(tabs.activeContents()!); break;
      case 'page.table': if (tabs.activeContents()) table(tabs.activeContents()!); break;
      case 'page.cite': {
        const c = tabs.activeContents();
        if (c) extras.cite(c).then(ok => (ok ? tabs.openInternal('cite') : toast(tr() ? 'Kaynakça yalnızca web sayfalarından çıkarılır.' : 'References can only be made from web pages.')));
        break;
      }
      case 'open.cite': tabs.openInternal('cite'); break;
      case 'open.cards': tabs.openInternal('cards'); break;
      case 'open.shortcuts': tabs.openInternal('shortcuts'); break;
      case 'privacy.lastHour': extras.wipeLastHour(win).then(ok => { if (ok) { tabs.forgetClosed(); toast(tr() ? 'Son 1 saatin izleri silindi.' : 'The last hour is wiped.'); } }); break;
      case 'ui.share': {
        const on = !settings.get<boolean>('privacy.shareMode');
        settings.set('privacy.shareMode', on);
        toast(on ? (tr() ? 'Ekran paylaşımı modu açık: adres ve yer imleri gizli.' : 'Screen sharing mode on: address and bookmarks hidden.') : (tr() ? 'Ekran paylaşımı modu kapandı.' : 'Screen sharing mode off.'));
        break;
      }
      case 'page.screenshot': shot(false); break;
      case 'page.screenshotFull': shot(true); break;
      case 'page.reader': reader(); break;
      case 'page.qr': qr(); break;
      case 'media.pip': tabs.pip(); break;
      case 'focus.toggle': focus.toggle(); break;
      case 'open.tasks': tabs.openInternal('tasks'); break;
      case 'open.stats': tabs.openInternal('stats'); break;
      case 'panel.toggle': if (settings.get<boolean>('panel.enabled')) send('ui:panel-toggle'); break;
      case 'adblock.toggleSite': { const u = tabs.active()?.state.url ?? ''; if (/^https?:/.test(u)) { adblock.toggleSite(new URL(u).hostname); tabs.reload(); } break; }
      case 'tab.close': if (tabs.active()) tabs.close(tabs.active()!.id); break;
      case 'view.cssOff':
        settings.set('appearance.customCssOn', false);
        toast(tr() ? "Kendi CSS'in kapatıldı." : 'Your CSS is off.');
        break;
      case 'tab.reopen': tabs.reopenClosed(); break;
      case 'open.watch': tabs.openInternal('watch'); break;
      case 'open.board': tabs.openInternal('board'); break;
      case 'open.timers': tabs.openInternal('timers'); break;
      case 'open.rss': tabs.openInternal('rss'); break;
      case 'open.offline': tabs.openInternal('offline'); break;
      case 'page.saveOffline': {
        const wc = tabs.activeContents();
        if (!wc || tabs.active()!.state.private) return toast(tr() ? 'Bu sayfa kaydedilemiyor.' : 'This page cannot be saved.');
        offline.save(wc).then(ok => toast(ok ? (tr() ? 'Sayfa çevrimdışı okumaya kaydedildi.' : 'Saved for offline reading.') : (tr() ? 'Bu sayfa kaydedilemiyor.' : 'This page cannot be saved.')));
        break;
      }
      case 'open.kit': tabs.openInternal('kit'); break;
      case 'page.sticky': {
        const wc = tabs.activeContents();
        if (!wc || tabs.active()!.state.private || !stickies.add(wc, tr())) toast(tr() ? 'Bu sayfaya not eklenemiyor.' : 'A note cannot be added here.');
        break;
      }
      case 'page.ruler': {
        const wc = tabs.activeContents();
        if (wc && /^(https?|file):/.test(wc.getURL())) stickies.ruler(wc, tr());
        break;
      }
      case 'page.install':
        if (!wc || tabs.active()!.state.private || !/^https?:/.test(wc.getURL())) return toast(tr() ? 'Yalnızca web siteleri uygulama olarak kurulur.' : 'Only websites can be installed as apps.');
        apps.install(win, wc, tabs.currentSpace()).then(name => name && toast(tr() ? `${name} kuruldu; simgesi masaüstünde.` : `${name} was installed; its icon is on the desktop.`)).catch(() => toast(tr() ? 'Uygulama kurulamadı.' : 'The app could not be installed.'));
        break;
      case 'open.passwords': tabs.openInternal('passwords'); break;
      case 'open.pdftools': tabs.openInternal('pdftools'); break;
      case 'page.copyCode': {
        const r = vault.copyCode(wc?.getURL() ?? '');
        if (r === 'locked') tabs.openInternal('passwords');
        toast(r === 'ok' ? (tr() ? 'Kod kopyalandı; pano 30 saniye sonra temizlenir.' : 'Code copied; the clipboard is cleared in 30 seconds.')
          : r === 'locked' ? (tr() ? 'Önce şifre kasasının kilidini aç.' : 'Unlock the password vault first.')
            : (tr() ? 'Bu site için iki adımlı anahtar kayıtlı değil.' : 'No two-step key is saved for this site.'));
        break;
      }
      case 'page.fillPassword': {
        const wc = tabs.activeContents();
        if (!wc) break;
        vault.fill(wc).then(r => {
          if (r === 'locked') {
            tabs.openInternal('passwords');
            toast(tr() ? 'Önce şifre kasasının kilidini aç.' : 'Unlock the password vault first.');
          } else if (r === 'none') toast(tr() ? 'Bu site için kayıt ya da giriş alanı yok.' : 'No entry or login field for this site.');
        });
        break;
      }
      case 'open.annotate': tabs.openInternal('annotate'); break;
      case 'page.annotate': {
        const wc = tabs.activeContents();
        if (!wc || tabs.active()!.state.private) return toast(tr() ? 'Bu sayfanın üzerine çizilemiyor.' : 'This page cannot be annotated.');
        annotate.capture(wc).then(ok => ok && tabs.openInternal('annotate'));
        break;
      }
      case 'file.open':
        dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: tr() ? 'PDF, görsel, metin' : 'PDF, image, text', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'txt', 'md', 'json', 'html', 'htm', 'mhtml'] }, { name: '*', extensions: ['*'] }] }).then(r => {
          if (r.filePaths[0]) tabs.create(pathToFileURL(r.filePaths[0]).href, { active: true });
        });
        break;
      case 'open.share': tabs.openInternal('share'); break;
      case 'page.savePdf': {
        const wc = tabs.activeContents();
        if (!wc) break;
        const base = wc.getTitle().replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'sayfa';
        dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), base + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] }).then(async r => {
          if (r.canceled || !r.filePath) return;
          try {
            await fs.promises.writeFile(r.filePath, await wc.printToPDF({ printBackground: true }));
            toast(tr() ? 'PDF kaydedildi.' : 'PDF saved.');
          } catch {
            toast(tr() ? 'PDF kaydedilemedi.' : 'Could not save the PDF.');
          }
        });
        break;
      }
      case 'tab.closeDuplicates': {
        const n = tabs.closeDuplicates();
        toast(n ? (tr() ? `${n} yinelenen sekme kapatıldı.` : `Closed ${n} duplicate tabs.`) : (tr() ? 'Yinelenen sekme yok.' : 'No duplicate tabs.'));
        break;
      }
      case 'pdf.mark': {
        const wc = tabs.activeContents();
        if (!wc || tabs.active()!.state.private) break;
        pdf.toggleMark(wc).then(n => toast(!n ? (tr() ? 'Bu sekmede açık bir PDF yok.' : 'No PDF in this tab.') : n > 0 ? (tr() ? `${n}. sayfaya yer imi eklendi.` : `Bookmarked page ${n}.`) : (tr() ? `${-n}. sayfanın yer imi kaldırıldı.` : `Removed bookmark on page ${-n}.`)));
        break;
      }
      case 'open.convert': tabs.openInternal('convert'); break;
      case 'open.games': tabs.openInternal('games'); break;
      case 'open.transfer': tabs.openInternal('transfer'); break;
      case 'open.macros': tabs.openInternal('macros'); break;
      case 'macro.record': {
        if (recorder.recording) {
          const n = recorder.stop();
          toast(n ? (tr() ? `Kayıt tamam: ${n} adım. Araçlar › Otomasyonlar.` : `Recorded ${n} steps. Tools › Automations.`) : (tr() ? 'Kaydedilecek bir adım olmadı.' : 'Nothing was recorded.'));
          break;
        }
        const wc = tabs.activeContents();
        if (!wc || tabs.active()!.state.private || !recorder.start(wc)) return toast(tr() ? 'Bu sayfada kayıt yapılamıyor.' : 'This page cannot be recorded.');
        send('ui:toast', { text: tr() ? 'Kayıt sürüyor: tıklamaların ve yazdıkların kaydediliyor (şifreler hariç).' : 'Recording your clicks and typing (not passwords).', action: { label: tr() ? 'Bitir' : 'Stop', id: 'macro.record' }, sticky: true });
        break;
      }
      case 'page.watch': {
        const t = tabs.active();
        if (!t || t.state.private || !watcher.add(t.state.url, t.state.title)) return toast(tr() ? 'Bu sayfa takip edilemiyor.' : 'This page cannot be watched.');
        toast(tr() ? 'Sayfa takibe alındı. Okuma ve takip › Sayfa takipçisi.' : 'Page is being watched. Read and watch › Page watcher.');
        break;
      }
      case 'page.hideElement': {
        const wc = tabs.activeContents();
        if (wc && !tabs.active()!.state.private) elementHider.pick(wc, tr());
        break;
      }
      case 'session.restoreCrashed':
        if (crashed.length) tabs.restoreSession(crashed.splice(0), tabs.count() === 1 && tabs.active()?.state.url === NEWTAB_URL);
        break;
      case 'tab.next': tabs.activateRelative(1); break;
      case 'tab.prev': tabs.activateRelative(-1); break;
      case 'tab.duplicate': if (tabs.active()) tabs.duplicate(tabs.active()!.id); break;
      case 'nav.back': tabs.back(); break;
      case 'nav.forward': tabs.forward(); break;
      case 'nav.reload': tabs.reload(); break;
      case 'nav.hardReload': tabs.reload(undefined, true); break;
      case 'nav.home': tabs.navigate(settings.get<string>('general.homepage') || NEWTAB_URL); break;
      case 'nav.stop': tabs.stop(); break;
      case 'ui.focusAddress': ui.focus(); send('ui:focus-address'); break;
      // A5: page → address bar → tabs → side bar → … → page
      case 'ui.nextPane': case 'ui.prevPane': {
        const inUi = ui.isFocused();
        if (!inUi) ui.focus();
        send('ui:pane', action === 'ui.nextPane' ? 1 : -1, inUi);
        break;
      }
      case 'ui.page': wc?.focus(); break;
      case 'ui.find': ui.focus(); send('ui:find'); break;
      case 'ui.toggleBookmarksBar': settings.set('appearance.showBookmarksBar', !settings.get<boolean>('appearance.showBookmarksBar')); break;
      case 'zoom.in': tabs.zoom(1); break;
      case 'zoom.out': tabs.zoom(-1); break;
      case 'zoom.reset': tabs.zoom(0); break;
      case 'page.print': if (wc) void printPage(wc); break;
      case 'page.fillForm': if (wc) fillForm(wc).then(n => toast(n ? (tr() ? `${n} alan dolduruldu.` : `Filled ${n} fields.`) : (tr() ? 'Doldurulacak alan yok. Bilgilerini Ayarlar > Genel\'e yaz.' : 'Nothing to fill. Enter your details in Settings > General.'))); break;
      case 'page.save': if (wc) wc.downloadURL(wc.getURL()); break;
      case 'app.devtools': if (wc && settings.get<boolean>('advanced.devtools')) wc.toggleDevTools(); break;
      case 'app.devtoolsUI': ui.toggleDevTools(); break;
      case 'app.fullscreen': win.setFullScreen(!win.isFullScreen()); break;
      case 'open.history': tabs.openInternal('history'); break;
      case 'open.downloads': tabs.openInternal('downloads'); break;
      case 'open.bookmarks': tabs.openInternal('bookmarks'); break;
      case 'open.settings': tabs.openInternal('settings'); break;
      case 'app.report': tabs.create(reportUrl(settings.get('general.language') !== 'en', app.getVersion(), os.release(), process.versions.chrome)); break;
      case 'open.about': tabs.openInActiveOrNew('zelvo://settings/#updates'); break;
      case 'bookmark.toggle': {
        const url = wc?.getURL();
        if (url && !url.startsWith('zelvo://')) {
          if (bookmarks.find(url)) bookmarks.removeByUrl(url);
          else bookmarks.add(url, wc!.getTitle());
        }
        break;
      }
      case 'update.install': updater.install(); break;
      case 'split.add': if (!tabs.splitAdd()) toast(tr() ? 'En fazla 4 sayfa yan yana açılır.' : 'At most 4 pages side by side.'); break;
      case 'split.toggle': if (tabs.snapshot().split) tabs.unsplit(); else tabs.splitWith(); break;
      case 'app.quit': app.quit(); break;
      default:
        if (action.startsWith('tab.index.')) tabs.activateIndex(Number(action.slice(10)));
    }
  };

  const onInput = (contents: WebContents) => {
    contents.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown' || recordingKeys.has(contents.id)) return;
      const action = shortcuts.match(input);
      if (!action) return;
      e.preventDefault();
      if ((action === 'tab.next' || action === 'tab.prev') && input.control && input.key === 'Tab' && settings.get<boolean>('tabs.switcher') && !lock.locked) return step(action === 'tab.next' ? 1 : -1);
      runAction(action);
    });
    // S4: letting go of Ctrl picks the highlighted tab.
    contents.on('before-input-event', (_e, input) => {
      if (switching && input.type === 'keyUp' && input.key === 'Control') commit();
    });
  };

  // E4: Ctrl+P shows a PDF of the page; Ctrl+P on that preview prints the page itself.
  const previews = new Map<string, WebContents>();
  const printPage = async (wc: WebContents) => {
    const source = previews.get(wc.getURL());
    if (source && !source.isDestroyed()) return source.print();
    // Private pages are printed directly so no copy of them is written to disk.
    if (source || tabs.active()?.state.private || !settings.get<boolean>('general.printPreview') || !/^(https?|file):/.test(wc.getURL()) || /\.pdf($|[?#])/i.test(wc.getURL())) return wc.print();
    try {
      const file = path.join(app.getPath('temp'), `zelvo-onizleme-${Date.now()}.pdf`);
      await fs.promises.writeFile(file, await wc.printToPDF({ printBackground: true }));
      const url = pathToFileURL(file).href;
      previews.set(url, wc);
      app.once('will-quit', () => fs.rmSync(file, { force: true }));
      tabs.create(url, { afterId: tabs.active()?.id });
      toast(tr() ? 'Yazdırmak için tekrar Ctrl+P.' : 'Press Ctrl+P again to print.');
    } catch {
      wc.print();
    }
  };
  const status = new Popup(win);
  offs.push(() => status.destroy());
  let switching: { ids: number[]; sel: number } | null = null;
  const commit = (id?: number) => {
    const target = id ?? switching?.ids[switching.sel];
    switching = null;
    popup.hide('switcher');
    if (target !== undefined) tabs.activate(target);
  };
  const step = (delta: number) => {
    const list = tabs.recent().slice(0, 12);
    if (list.length < 2) return;
    switching ??= { ids: list.map(t => t.id), sel: 0 };
    switching.sel = (switching.sel + delta + switching.ids.length) % switching.ids.length;
    const cards = switching.ids.map((id, i) => {
      const t = list.find(x => x.id === id);
      if (!t) return '';
      const img = tabs.thumbOf(id);
      return `<div class="card${i === switching!.sel ? ' sel' : ''}" data-a="${id}"><div class="ph">${img ? `<img src="${img}">` : ''}</div><div class="t">${escHtml(t.title || t.url)}</div></div>`;
    }).join('');
    const [w, h] = win.getContentSize();
    const height = Math.ceil(switching.ids.length / 4) * 146 + 20;
    popup.show('switcher', `<div class="grid">${cards}</div>`, { x: (w - 760) / 2, y: (h - height) / 2, width: 760, height }, a => commit(Number(a)));
  };
  win.on('blur', () => switching && commit());
  onInput(ui);
  // Floating views close when the user goes back to a page or presses Escape.
  tabs.onContentsCreated = wc => {
    onInput(wc);
    linkStatus(win, wc, status);
    rightWheel(wc, dir => {
      TabManager.skipMenuUntil = Date.now() + 2000;
      tabs.activateRelative(dir);
    });
    wc.on('focus', () => popup.kind !== 'switcher' && popup.kind !== 'save' && popup.hide());
    wc.on('before-input-event', (_e, input) => input.key === 'Escape' && popup.hide());
  };
  tabs.onResultSite = (what, host) => {
    if (what === 'only') {
      const url = onlySite(tabs.activeContents()?.getURL() ?? '', host, filtersFromSettings(settings.all()));
      if (url) tabs.navigate(url);
      return;
    }
    const key = what === 'hide' ? 'search.blacklist' : 'search.favorites';
    const list = splitList(settings.get(key));
    const has = list.includes(host);
    if (what === 'hide') settings.set('search.blacklistEnabled', true);
    settings.set(key, (has && what === 'star' ? list.filter(x => x !== host) : has ? list : [...list, host]).join(', '));
    toast(what === 'hide' ? (tr() ? `${host} artık aramalarda çıkmaz. Ayarlar → Arama'dan geri alabilirsin.` : `${host} is now left out of searches. Undo it in Settings → Search.`)
      : has ? (tr() ? `${host} artık öne çıkarılmıyor.` : `${host} is no longer highlighted.`) : (tr() ? `${host} sonuçları öne çıkarılıyor.` : `Results from ${host} are highlighted.`));
  };
  // A filter changed while results are on screen: the same search runs again with it.
  const filterKeys = new Set<string>();
  listen(settings, 'change', (key: string) => {
    if (key === 'search.favorites') for (const wc of tabs.allContents()) markResults(wc);
    if (![...SET_KEYS, 'search.blacklist', 'search.blacklistEnabled'].includes(key)) return;
    if (!filterKeys.size) setTimeout(() => {
      const keys = [...filterKeys];
      filterKeys.clear();
      if (win.isDestroyed() || lock.locked) return;
      const wc = tabs.activeContents();
      const url = wc && searchAgain(wc.getURL(), filtersFromSettings(settings.all()), keys);
      if (url) tabs.navigate(url);
    }, 50);
    filterKeys.add(key);
  });
  tabs.onPeek = (url, priv, part) => openPeek(win, url, priv ? PRIVATE_PARTITION : part, u => tabs.create(u, { private: priv }), hidden);
  tabs.onPageReady = wc => {
    resetForcedDark(wc);
    applyForcedDark(wc);
    styleExtras(wc);
    searches.fromUrl(wc.getURL(), wc.session === session.fromPartition(PRIVATE_PARTITION));
    installGestures(wc, code => {
      const action = keymap.gestures()[code];
      if (action) runAction(action);
    });
  };
  shortcuts.load(keymap.shortcuts());

  win.on('app-command', (_e, cmd) => {
    if (cmd === 'browser-backward') tabs.back();
    if (cmd === 'browser-forward') tabs.forward();
  });

  // G3: the interface alone is zoomed; the pages in it keep their own zoom.
  const applyScale = () => {
    if (!ui.isDestroyed()) ui.setZoomFactor((settings.get<number>('appearance.uiScale') || 100) / 100);
  };
  ui.on('did-finish-load', applyScale);
  listen(settings, 'change', (key: string) => {
    if (key === 'appearance.uiScale' || key === '*') {
      applyScale();
      try { win.setTitleBarOverlay(titleBarColors(privateFront)); } catch { /* not supported */ }
    }
  });
  win.on('enter-full-screen', () => send('ui:window-fullscreen', true));
  win.on('leave-full-screen', () => send('ui:window-fullscreen', false));

  // G1: "by time" means dark between the two times.
  const themeSource = (): 'system' | 'light' | 'dark' => {
    const t = settings.get<string>('appearance.theme');
    if (t !== 'schedule') return t as 'system' | 'light' | 'dark';
    const mins = (s: string, d: number) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
    const from = mins(settings.get<string>('appearance.darkFrom'), 19 * 60);
    const to = mins(settings.get<string>('appearance.darkTo'), 7 * 60);
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    const dark = from > to ? cur >= from || cur < to : cur >= from && cur < to;
    return dark ? 'dark' : 'light';
  };
  const applyTheme = () => {
    nativeTheme.themeSource = themeSource();
    try {
      win.setTitleBarOverlay(titleBarColors(privateFront));
    } catch {
      /* not supported */
    }
  };
  applyTheme();
  const themeTimer = setInterval(() => settings.get('appearance.theme') === 'schedule' && applyTheme(), 60_000);
  offs.push(() => clearInterval(themeTimer));
  listen(nativeTheme, 'updated', applyTheme);
  listen(settings, 'change', (key: string) => {
    if (key === 'appearance.theme' || key === 'appearance.darkFrom' || key === 'appearance.darkTo' || key === 'appearance.compact' || key === 'appearance.tabHeight' || key === 'appearance.customColors' || key === 'appearance.colorText' || key === '*') applyTheme();
    if (key.startsWith('appearance.forceDark') || key === '*') for (const wc of tabs.allContents()) applyForcedDark(wc);
  });

  listen(updater, 'status', s => send('ui:update', s));
  listen(downloads, 'change', () => send('ui:downloads', downloads.activeCount()));
  listen(downloads, 'started', () => send('ui:download-started'));
  listen(downloads, 'done', (d: { state: string }) => d.state === 'completed' && send('ui:download-done'));
  listen(bookmarks, 'change', () => send('ui:bookmarks'));

  win.once('ready-to-show', () => {
    if (!hidden) win.show();
  });
  win.loadFile(path.join(app.getAppPath(), 'dist', 'ui', 'index.html'));
  ui.once('did-finish-load', () => {
    if (versionChanged()) send('ui:toast', { text: settings.get('general.language') === 'en' ? 'Zelvo was updated.' : 'Zelvo güncellendi.', action: { label: settings.get('general.language') === 'en' ? "What's new" : 'Neler yeni', id: 'open.whatsnew' }, sticky: true });
    if (extra.guest) tabs.guest = true;
    if (extra.adopt) return extra.adopt.forEach(t => tabs.adopt(t));
    if (restore?.length) return tabs.restoreSession(restore, false);
    const urls = initialUrls.length ? initialUrls : [NEWTAB_URL];
    if (settings.get<boolean>('appearance.startupAnimation')) tabs.holdViews(450);
    urls.forEach((u, i) => tabs.create(u, { active: i === 0 }));
    if (crashed.length) {
      const tr = settings.get('general.language') === 'tr';
      send('ui:toast', {
        text: tr ? `Zelvo geçen sefer düzgün kapanmadı. ${crashed.length} sekme geri yüklenebilir.` : `Zelvo did not close properly last time. ${crashed.length} tabs can be restored.`,
        action: { label: tr ? 'Geri yükle' : 'Restore', id: 'session.restoreCrashed' }, sticky: true,
      });
    }
  });
  // The UI document must never navigate away.
  ui.on('will-navigate', e => e.preventDefault());
  ui.setWindowOpenHandler(() => ({ action: 'deny' }));

  const moveToWindow = (tabId: number | number[]): void => {
    if (lock.locked) return;
    const moved = [tabId].flat().flatMap(i => tabs.release(i) ?? []);
    if (moved.length) createBrowserWindow([], undefined, [], { adopt: moved });
  };
  const context = { win, tabs, runAction, panel, moveToWindow, popup };
  windows.push(context);
  win.on('focus', () => {
    windows.splice(windows.indexOf(context), 1);
    windows.push(context);
  });
  win.on('closed', () => {
    windows.splice(windows.indexOf(context), 1);
    offs.forEach(off => off());
    tabs.destroy();
  });
  onCreated(context);
  return context;
}
