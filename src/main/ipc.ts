import { apps } from './apps';
import { forgetSpace, isIsolated, partitionOf, setIsolated, userSessions } from './spaces';
import { extras } from './extras';
import { PACKS } from '../shared/packs';
import { parsePages } from '../shared/newtab';
import { SETTINGS_BY_KEY } from '../shared/settings';
import { askReset } from './reset';
import { clipHistory } from './cliphistory';
import { badges } from './badges';
import { themes, backgroundData } from './themes';
import { todos, previousSession } from './todos';
import { readingList } from './readinglist';
import { safety, certificateFor } from './safety';
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { session, app, clipboard, dialog, ipcMain, Menu, screen, shell, type IpcMainInvokeEvent } from 'electron';
import { logDir } from './crashlog';
import { isDefaultBrowser, makeDefault } from './defaultbrowser';
import { clearWords, findWords } from './findwords';
import { menuUse } from './menuuse';
import { withWords } from '../shared/searchwords';
import { keymap } from './keymap';
import { sitePrefs } from './siteprefs';
import { elementHider } from './elementhider';
import { watcher } from './watcher';
import { boards } from './board';
import { recorder } from './recorder';
import { extensions } from './extensions';
import { offline } from './offline';
import { rss } from './rss';
import { vault } from './vault';
import { pdf } from './pdf';
import { share } from './share';
import * as annotate from './annotate';
import { timers } from './timers';
import { boardToMarkdown } from '../shared/boardexport';
import { DEFAULT_SHORTCUTS } from './shortcuts';
import { ACTION_LABELS, DEFAULT_GESTURES } from '../shared/actions';
import { recordingKeys } from './window';
import { findProfiles, importProfile } from './importer';
import { parseBookmarkHtml, toBookmarkHtml } from '../shared/bookmarkhtml';
import { BACKUP_FILES, exportBackup, importBackup } from './backup';
import { lifecycle } from './lifecycle';
import { listProfiles, currentProfile, createProfile, renameProfile, openProfile, deleteProfile } from './profiles';
import { stats } from './stats';
import { focus } from './focus';
import { notes } from './notes';
import { findOwn } from './findown';
import { wordsIn } from '../shared/words';
import { panelApps } from './panel';
import { copyImage, getHandoff, saveImage } from './pagetools';
import { fulltext } from './fulltext';
import { permissions } from './permissions';
import { adblock } from './adblock';
import { lock } from './lock';
import { windows, type BrowserWindowContext } from './window';
import { settings } from './settings-service';
import { history } from './history';
import { bookmarks } from './bookmarks';
import { downloads } from './downloads';
import { updater } from './updater';
import { addCustom, addFolder, listBuiltin, listCustom, removeCustom } from './backgrounds';
import { searches } from './searches';
import { SETTINGS, CATEGORIES, searchSettings, type Lang } from '../shared/settings';
import type { Rect, Suggestion } from '../shared/types';
import { resolveInput, googleSearchUrl } from '../shared/url';
import { filtersFromSettings, parseCustomModes, parseSets, saveSet, describeFilters, splitList, SEARCH_CHOICES, SET_KEYS, SEARCH_LANGS, SEARCH_COUNTRIES } from '../shared/search';
import { quickAnswer } from '../shared/calc';
import { escHtml } from './popup';
import { mediaState, mediaToggle, mediaSeek } from './media';
import { NEWTAB_URL, GROUP_COLORS, PRIVATE_PARTITION } from './tabs';
import { sessions } from './sessions';
import { tiles } from './tiles';
import { exportTheme, importTheme } from './appearance';

type Handler = (...args: any[]) => unknown;

function str(v: unknown, max = 4096): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** The handlers bound to one window. */
function apiFor(ctx: BrowserWindowContext): { ui: Record<string, Handler>; internal: Record<string, Handler>; lockedOk: Set<string> } {
  const { win, tabs, runAction, panel, moveToWindow, popup } = ctx;
  const ui = win.webContents;
  const send = (channel: string, ...args: unknown[]) => {
    if (!ui.isDestroyed()) ui.send(channel, ...args);
  };

  const appInfo = () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
    platform: `${process.platform} ${process.arch}`,
    packaged: app.isPackaged,
  });

  // ---------------------------------------------------------------- UI (browser chrome) API
  /** G2/E6: connection, certificate, cookies, permissions and what was blocked. */
  const PERMS: [string, string, string][] = [['media', 'Kamera ve mikrofon', 'Camera and microphone'], ['geolocation', 'Konum', 'Location'], ['notifications', 'Bildirimler', 'Notifications'], ['clipboard-read', 'Panoyu okuma', 'Read clipboard']];
  const toggleIsolated = async (space: string): Promise<boolean> => {
    const tr = settings.get('general.language') === 'tr';
    const on = !isIsolated(space);
    const part = partitionOf(space);
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: tr ? ['Vazgeç', on ? 'Ayır' : 'Birleştir ve oturumları sil'] : ['Cancel', on ? 'Separate' : 'Join and sign out'], defaultId: 1, cancelId: 0, noLink: true,
      message: on ? (tr ? `"${space}" alanının hesapları ayrılsın mı?` : `Separate the sign-ins of "${space}"?`) : (tr ? `"${space}" alanı ortak hesaplara dönsün mü?` : `Return "${space}" to the shared sign-ins?`),
      detail: on
        ? (tr ? 'Bu alanda sitelere yeniden giriş yaparsın; böylece aynı sitede ikinci bir hesap kullanabilirsin. Diğer alanlardaki oturumların değişmez. Bu alandaki açık sayfalar yeniden yüklenir; yarım kalan formlar silinir.' : 'You sign in to sites again in this workspace, so you can use a second account there. Other workspaces stay as they are. The pages open in this one are loaded again; unfinished forms are lost.')
        : (tr ? 'Bu alanda açtığın ikinci hesapların oturumları silinir. Açık sayfalar yeniden yüklenir.' : 'The second accounts of this workspace are signed out. Its open pages are loaded again.'),
    });
    if (r.response !== 1) return false;
    setIsolated(space, on);
    if (!on && part) await forgetSpace(part);
    return true;
  };
  const siteReport = async (x: number, y: number, again = false): Promise<void> => {
    const state = tabs.active()?.state;
    if (!state || !/^https?:/.test(state.url)) return;
    if (popup.kind === 'report' && !again) return popup.hide();
    const tr = settings.get('general.language') === 'tr';
    const { hostname: host, origin, protocol } = new URL(state.url);
    const blocked = tabs.blockedOn();
    const cookies = await (tabs.activeContents()?.session ?? session.defaultSession).cookies.get({ url: state.url });
    const perms = permissions.list().filter(p => p.origin.replace(/\/$/, '') === origin);
    const cert = protocol === 'https:' ? certificateFor(host) : undefined;
    const row = (k: string, v: string) => `<div class="row"><span class="t">${k}</span><span>${v}</span></div>`;
    const day = (s: number) => new Date(s * 1000).toLocaleDateString(tr ? 'tr-TR' : 'en-GB');
    popup.show('report', `<div class="t">${escHtml(host)}</div><div class="u">${protocol === 'https:' ? (tr ? 'Bağlantı şifreli (HTTPS)' : 'Encrypted connection (HTTPS)') : (tr ? 'Bağlantı ŞİFRESİZ' : 'Connection NOT encrypted')}</div>
      ${cert ? row(tr ? 'Sertifikayı veren' : 'Issued by', escHtml(cert.issuer)) + row(tr ? 'Geçerlilik' : 'Valid', `${day(cert.from)} – ${day(cert.to)}`) + `<div class="u" title="${escHtml(cert.fingerprint)}">${tr ? 'Parmak izi' : 'Fingerprint'}: ${escHtml(cert.fingerprint)}</div>` : ''}
      ${row(tr ? 'Çerez' : 'Cookies', state.private ? '—' : String(cookies.length))}
      <div class="u">${tr ? 'Site izinleri' : 'Site permissions'}</div>
      ${PERMS.map(([p, trName, enName]) => {
        const v = permissions.get(origin, p, state.private);
        const b = (val: string, label: string, on: boolean) => `<button data-a="p|${p}|${val}" style="${on ? 'outline:2px solid #5b5fef' : 'opacity:.75'}">${label}</button>`;
        return `<div class="row"><span class="t">${tr ? trName : enName}</span><span style="margin-left:auto;display:flex;gap:4px">${b('ask', tr ? 'Sor' : 'Ask', v === undefined)}${b('allow', tr ? 'İzin' : 'Allow', v === true)}${b('deny', tr ? 'Engel' : 'Block', v === false)}</span></div>`;
      }).join('')}
      ${row(tr ? 'Engellenen istek' : 'Blocked requests', String(state.blocked))}
      ${blocked.slice(0, 40).map(([h, n]) => `<div class="row"><span class="u">${escHtml(h)}</span><span style="margin-left:auto">${n}</span></div>`).join('')}
      <div class="row"><button data-a="close">${tr ? 'Kapat' : 'Close'}</button></div>`, { x, y: y + 4, width: 360, height: Math.min(560, (cert ? 330 : 260) + blocked.length * 24) }, a => {
      const [kind, perm, val] = a.split('|');
      if (kind !== 'p' || !PERMS.some(x => x[0] === perm)) return popup.hide();
      if (val === 'ask') permissions.remove(origin, perm);
      else permissions.set(origin, perm, val === 'allow', state.private);
      void siteReport(x, y, true);
    });
  };

  let recordFile = '';
  let lastCpu = os.cpus().map(c => ({ ...c.times }));
  let lastNet: { rx: number; tx: number; at: number } | null = null;
  let netSpeed = { down: 0, up: 0 };
  const readNet = (): Promise<void> => new Promise(res => {
    execFile('netstat', ['-e'], { windowsHide: true, timeout: 3000 }, (err, out) => {
      if (!err) {
        const m = /Bytes\s+(\d+)\s+(\d+)/i.exec(out);
        if (m) {
          const now = { rx: Number(m[1]), tx: Number(m[2]), at: Date.now() };
          if (lastNet && now.at > lastNet.at) {
            const dt = (now.at - lastNet.at) / 1000;
            netSpeed = { down: Math.max(0, Math.round((now.rx - lastNet.rx) / dt)), up: Math.max(0, Math.round((now.tx - lastNet.tx) / dt)) };
          }
          lastNet = now;
        }
      }
      res();
    });
  });
  const diskUse = (): number => {
    try {
      const s = fs.statfsSync(path.parse(app.getPath('userData')).root);
      return Math.round((1 - s.bavail / s.blocks) * 100);
    } catch {
      return 0;
    }
  };
  const systemStats = () => {
    const now = os.cpus().map(c => ({ ...c.times }));
    let busy = 0;
    let total = 0;
    now.forEach((t, i) => {
      const p = lastCpu[i] ?? t;
      const all = (t.user - p.user) + (t.nice - p.nice) + (t.sys - p.sys) + (t.irq - p.irq) + (t.idle - p.idle);
      total += all;
      busy += all - (t.idle - p.idle);
    });
    lastCpu = now;
    const m = app.getAppMetrics();
    const cores = Math.max(1, os.cpus().length);
    return {
      cpu: total ? Math.round((busy / total) * 100) : 0,
      ram: Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100),
      appCpu: Math.round(m.reduce((a, p) => a + p.cpu.percentCPUUsage, 0) / cores * 10) / 10,
      appRam: Math.round(m.reduce((a, p) => a + p.memory.workingSetSize, 0) / 1024),
      ramTotal: Math.round(os.totalmem() / 1048576),
      disk: diskUse(),
      down: netSpeed.down,
      up: netSpeed.up,
    };
  };
  const uiApi: Record<string, Handler> = {
    'ready': () => ({ settings: settings.all(), tabs: tabs.snapshot(), app: appInfo(), update: updater.status, downloads: downloads.activeCount() }),
    'tabs.new': (url?: unknown) => tabs.create(str(url) || NEWTAB_URL),
    'tabs.close': (id: unknown) => tabs.close(num(id)),
    'tabs.activate': (id: unknown) => tabs.activate(num(id)),
    'tabs.move': (id: unknown, index: unknown) => tabs.move(num(id), num(index)),
    'tabs.detach': (id: unknown, x: unknown, y: unknown) => {
      // E5: dropped on another window's tab strip, the tab joins that window.
      const target = windows.find(c => {
        if (c === ctx || c.win.isDestroyed() || c.win.isMinimized()) return false;
        const b = c.win.getContentBounds();
        const inside = num(x) >= b.x && num(x) <= b.x + b.width && num(y) >= b.y && num(y) <= b.y + b.height;
        return inside && (settings.get('tabs.layout') === 'vertical' ? num(x) <= b.x + 260 : num(y) <= b.y + 90);
      });
      if (!target) return moveToWindow(num(id));
      const tab = tabs.release(num(id), true);
      if (!tab) return;
      target.tabs.adopt(tab);
      target.win.focus();
      if (!tabs.count()) win.close();
    },
    'site.info': (x: unknown, y: unknown) => siteReport(num(x), num(y)),
    'tabs.preview': async (id: unknown, x: unknown, y: unknown) => {
      const t = await tabs.thumbnail(num(id));
      if (!t || t.active) return popup.hide('preview');
      popup.show('preview', `<div class="t">${escHtml(t.title)}</div><div class="u">${escHtml(t.url)}</div>${t.image ? `<img src="${t.image}" style="margin-top:6px">` : ''}`, { x: num(x), y: num(y), width: 260, height: t.image ? 208 : 54 });
    },
    'tabs.previewHide': () => popup.hide('preview'),
    'media.player': async (x: unknown, y: unknown) => {
      if (popup.kind === 'player') return popup.hide();
      const tr = settings.get('general.language') === 'tr';
      const draw = async () => {
        const list = tabs.mediaTabs();
        const rows = await Promise.all(list.map(async t => {
          const m = await mediaState(t.wc);
          const time = m ? `${Math.floor(m.time / 60)}:${String(Math.floor(m.time % 60)).padStart(2, '0')}` : '';
          const vol = Math.round((tabs.get(t.id)?.state.volume ?? 1) * 100);
          return `<div class="row"><div class="t" data-a="go:${t.id}">${escHtml(t.title)}</div><span class="u">${time}</span></div>
            <div class="row"><button data-a="back:${t.id}">« 10</button><button data-a="play:${t.id}">${!m || m.paused ? '▶' : '❚❚'}</button><button data-a="fwd:${t.id}">10 »</button><button data-a="mute:${t.id}">${t.muted ? (tr ? 'Sesi aç' : 'Unmute') : (tr ? 'Sessiz' : 'Mute')}</button></div>
            <div class="row"><span class="u">${tr ? 'Ses' : 'Volume'}</span><button data-a="vdown:${t.id}">−</button><span style="min-width:44px;text-align:center">%${vol}</span><button data-a="vup:${t.id}">+</button></div>`;
        }));
        const head = list.length > 1 ? `<div class="row"><button data-a="muteall:0">${tr ? 'Hepsini sustur' : 'Mute all'}</button><button data-a="unmuteall:0">${tr ? 'Hepsinin sesini aç' : 'Unmute all'}</button></div>` : '';
        popup.show('player', head + rows.join('') || `<div class="u">${tr ? 'Oynatılan bir şey yok.' : 'Nothing is playing.'}</div>`, { x: num(x) - 320, y: num(y), width: 320, height: Math.max(48, list.length * 100 + (head ? 52 : 18)) }, async a => {
          const [act, id] = a.split(':');
          if (act === 'muteall' || act === 'unmuteall') {
            for (const m of tabs.mediaTabs()) if (m.muted !== (act === 'muteall')) tabs.toggleMute(m.id);
            return void setTimeout(() => popup.kind === 'player' && void draw(), 150);
          }
          const t = tabs.mediaTabs().find(m => m.id === Number(id));
          if (!t) return popup.hide();
          if (act === 'go') {
            popup.hide();
            return tabs.activate(t.id);
          }
          if (act === 'play') await mediaToggle(t.wc);
          else if (act === 'mute') tabs.toggleMute(t.id);
          else if (act === 'vup' || act === 'vdown') tabs.setMedia(t.id, { volume: Math.round(((tabs.get(t.id)?.state.volume ?? 1) + (act === 'vup' ? 0.1 : -0.1)) * 10) / 10 });
          else await mediaSeek(t.wc, act === 'fwd' ? 10 : -10);
          setTimeout(() => popup.kind === 'player' && void draw(), 150);
        });
      };
      await draw();
    },
    'spaces.menu': () => {
      const tr = settings.get('general.language') === 'tr';
      const current = tabs.currentSpace();
      Menu.buildFromTemplate([
        ...tabs.spaceNames().map(n => ({ label: n.replace(/&/g, '&&'), type: 'radio' as const, checked: n === current, click: () => tabs.switchSpace(n) })),
        { type: 'separator' },
        { label: tr ? 'Bu alanın hesapları ayrı olsun (ikinci hesap)' : 'Separate sign-ins in this workspace (second account)', type: 'checkbox', checked: isIsolated(current), enabled: !!current, click: () => void toggleIsolated(current) },
        { label: tr ? 'Alanları düzenle…' : 'Edit workspaces…', click: () => tabs.openInActiveOrNew('zelvo://settings/#tabs') },
      ]).popup({ window: win });
    },
    'tabs.mute': (id: unknown) => tabs.toggleMute(num(id)),
    // Frees Zelvo's own memory: tabs out of sight are put to sleep and the caches are emptied.
    'memory.free': async () => {
      const used = () => app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024;
      const asleep = () => windows.reduce((n, c) => n + c.tabs.allStates().filter(x => x.sleeping).length, 0);
      const before = used();
      const sleptBefore = asleep();
      for (const c of windows) for (const x of c.tabs.allStates()) c.tabs.sleep(x.id);
      for (const ses of userSessions()) {
        await ses.clearCache();
        await ses.clearCodeCaches({});
      }
      // The sleeping tabs' processes need a moment to end before they stop being counted.
      await new Promise(r => setTimeout(r, 1500));
      return { tabs: asleep() - sleptBefore, mb: Math.max(0, Math.round(before - used())) };
    },
    'sys.stats': async (detail: unknown) => {
      if (detail) await readNet();
      return systemStats();
    },
    'rail.menu': (id: unknown) => {
      const tr = settings.get('general.language') === 'tr';
      const key = str(id, 400);
      const list = (): { title: string; url: string }[] => { try { return JSON.parse(settings.get<string>('panel.railCustom') || '[]'); } catch { return []; } };
      const items: Electron.MenuItemConstructorOptions[] = [];
      if (key.startsWith('u:')) items.push({ label: tr ? 'Şeritten kaldır' : 'Remove from strip', click: () => settings.set('panel.railCustom', JSON.stringify(list().filter(x => x.url !== key.slice(2)))) });
      items.push(
        { label: tr ? 'Şu anki sayfayı şeride ekle' : 'Add this page to the strip', click: () => runAction('rail.addPage') },
        { label: tr ? 'Sırayı sıfırla' : 'Reset the order', click: () => settings.set('panel.railOrder', '') },
        { type: 'separator' },
        { label: tr ? 'Şerit ayarları…' : 'Strip settings…', click: () => tabs.openInternal('settings', '#tools') },
      );
      Menu.buildFromTemplate(items).popup({ window: win });
    },
    'record.state': (on: unknown) => {
      if (on) {
        const dir = settings.get<string>('downloads.directory') || app.getPath('downloads');
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
        recordFile = path.join(dir, `Zelvo-kayit-${stamp}.webm`);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(recordFile, '');
        return true;
      }
      const f = recordFile;
      recordFile = '';
      if (f) shell.showItemInFolder(f);
      return f;
    },
    'record.chunk': (data: unknown) => {
      if (recordFile && data instanceof Uint8Array) fs.appendFileSync(recordFile, data);
    },
    'tabs.rename': (id: unknown, name: unknown) => tabs.setMark(num(id), { name: str(name, 80).trim() || undefined }),
    'tabs.note': (id: unknown, note: unknown) => tabs.setMark(num(id), { note: str(note, 120).trim() || undefined }),
    'address.menu': () => {
      const tr = settings.get('general.language') === 'tr';
      Menu.buildFromTemplate([
        { label: tr ? 'Kes' : 'Cut', role: 'cut' },
        { label: tr ? 'Kopyala' : 'Copy', role: 'copy' },
        { label: tr ? 'Yapıştır' : 'Paste', role: 'paste' },
        { label: tr ? 'Yapıştır ve git' : 'Paste and go', click: async () => {
          const text = (await clipboard.readText()).trim();
          if (text) tabs.navigate(text);
        } },
        { type: 'separator' },
        { label: tr ? 'Tümünü seç' : 'Select all', role: 'selectAll' },
      ]).popup({ window: win });
    },
    'bookmarks.drop': (url: unknown, title: unknown) => {
      const u = str(url, 4096);
      if (/^(https?|file):/.test(u) && !bookmarks.find(u)) bookmarks.add(u, str(title, 300) || u);
    },
    'tabs.menuMany': (list: unknown) => {
      const ids = (Array.isArray(list) ? list.map(num) : []).filter(i => tabs.get(i));
      if (ids.length < 2) return;
      const tr = settings.get('general.language') === 'tr';
      const n = ids.length;
      const groups = tabs.groupList();
      Menu.buildFromTemplate([
        { label: tr ? `${n} sekmeyi kapat` : `Close ${n} tabs`, click: () => ids.forEach(i => tabs.close(i)) },
        { label: tr ? 'Yeni pencereye taşı' : 'Move to new window', enabled: tabs.snapshot().tabs.length > n, click: () => moveToWindow(ids) },
        { label: tr ? 'Yeni gruba ekle' : 'Add to new group', click: () => {
          const g = tabs.createGroup(ids[0]);
          ids.slice(1).forEach(i => tabs.addToGroup(i, g));
          send('ui:group-rename', g);
        } },
        ...(groups.length ? [{ label: tr ? 'Gruba ekle' : 'Add to group', submenu: groups.map(g => ({ label: g.name || (tr ? 'Adsız grup' : 'Unnamed group'), click: () => ids.forEach(i => tabs.addToGroup(i, g.id)) })) }] : []),
        ...(tabs.spaceNames().length > 1 ? [{ label: tr ? 'Çalışma alanına taşı' : 'Move to workspace', submenu: tabs.spaceNames().filter(s => s !== tabs.currentSpace()).map(s => ({ label: s.replace(/&/g, '&&'), click: () => ids.forEach(i => tabs.moveToSpace(i, s)) })) }] : []),
        { label: tr ? 'Sesi kapat / aç' : 'Mute / unmute', click: () => ids.forEach(i => tabs.toggleMute(i)) },
      ]).popup({ window: win });
    },
    'tabs.menu': (id: unknown) => {
      const tid = num(id);
      const tab = tabs.get(tid);
      if (!tab) return;
      const tr = settings.get('general.language') === 'tr';
      const groups = tabs.groupList();
      const snapNow = tabs.snapshot();
      Menu.buildFromTemplate([
        { label: tr ? 'Yeni sekme' : 'New tab', click: () => tabs.create(NEWTAB_URL, { afterId: tid }) },
        { label: tr ? 'Yeniden yükle' : 'Reload', click: () => tabs.reload(tid) },
        { label: tr ? 'Çoğalt' : 'Duplicate', click: () => tabs.duplicate(tid) },
        { label: tr ? 'Ad ver…' : 'Rename…', click: () => send('ui:tab-rename', tid) },
        { label: tab.state.note ? (tr ? 'Notu değiştir…' : 'Change note…') : (tr ? 'Not iliştir…' : 'Attach a note…'), click: () => send('ui:tab-note', tid) },
        ...(tab.state.note ? [{ label: tr ? 'Notu kaldır' : 'Remove note', click: () => tabs.setMark(tid, { note: undefined }) }] : []),
        { label: tr ? 'Renk' : 'Color', submenu: [['', 'Yok', 'None'], ['#ef4444', 'Kırmızı', 'Red'], ['#f97316', 'Turuncu', 'Orange'], ['#eab308', 'Sarı', 'Yellow'], ['#22c55e', 'Yeşil', 'Green'], ['#3b82f6', 'Mavi', 'Blue'], ['#a855f7', 'Mor', 'Purple']].map(([c, a, b]) => ({ label: tr ? a : b, type: 'radio' as const, checked: (tab.state.color ?? '') === c, click: () => tabs.setMark(tid, { color: c || undefined }) })) },
        ...(/^https?:/.test(tab.state.url) && !tab.state.private ? [{ label: tr ? 'Bu sitenin rengi' : 'Colour of this site', submenu: [['', 'Yok', 'None'], ['#ef4444', 'Kırmızı', 'Red'], ['#f97316', 'Turuncu', 'Orange'], ['#eab308', 'Sarı', 'Yellow'], ['#22c55e', 'Yeşil', 'Green'], ['#3b82f6', 'Mavi', 'Blue'], ['#a855f7', 'Mor', 'Purple']].map(([c, a, b]) => ({ label: tr ? a : b, type: 'radio' as const, checked: (sitePrefs.get(tab.state.url).color ?? '') === c, click: () => { sitePrefs.set(tab.state.url, { color: c }); tabs.setMark(tid, {}); } })) }] : []),
        { label: tr ? 'Kilitle (kapanmasın)' : 'Lock (keep open)', type: 'checkbox', checked: !!tab.state.locked, click: () => { tabs.activate(tid); runAction('tab.lock'); } },
        ...(tabs.spaceNames().length > 1 ? [{ label: tr ? 'Çalışma alanına taşı' : 'Move to workspace', submenu: tabs.spaceNames().filter(n => n !== tabs.currentSpace()).map(n => ({ label: n.replace(/&/g, '&&'), click: () => tabs.moveToSpace(tid, n) })) }] : []),
        { label: tr ? 'Yeni pencereye taşı' : 'Move to new window', enabled: snapNow.tabs.length > 1, click: () => moveToWindow(tid) },
        { label: tab.state.pinned ? (tr ? 'Sabitlemeyi kaldır' : 'Unpin') : (tr ? 'Sabitle' : 'Pin'), click: () => tabs.togglePin(tid) },
        { label: tab.state.muted ? (tr ? 'Sesi aç' : 'Unmute site') : (tr ? 'Sesi kapat' : 'Mute site'), click: () => tabs.toggleMute(tid) },
        { type: 'separator' },
        { label: tr ? 'Yeni gruba ekle' : 'Add to new group', click: () => { const g = tabs.createGroup(tid); send('ui:group-rename', g); } },
        ...(groups.length ? [{ label: tr ? 'Gruba ekle' : 'Add to group', submenu: groups.map(g => ({ label: g.name || (tr ? 'Adsız grup' : 'Unnamed group'), click: () => tabs.addToGroup(tid, g.id) })) }] : []),
        ...(tab.state.groupId ? [{ label: tr ? 'Gruptan çıkar' : 'Remove from group', click: () => tabs.removeFromGroup(tid) }] : []),
        { type: 'separator' },
        { label: tr ? 'Bölünmüş ekranda aç' : 'Open in split view', enabled: tid !== snapNow.activeId, click: () => tabs.splitWith(tid) },
        ...(snapNow.split ? [{ label: tr ? 'Bölünmüş ekranı kapat' : 'Close split view', click: () => tabs.unsplit() }, { label: tr ? 'Yerlerini değiştir' : 'Swap sides', click: () => tabs.swapSplit() }] : []),
        { label: tr ? 'Sekmeyi şimdi uyut' : 'Put tab to sleep now', enabled: !tab.state.sleeping && tid !== snapNow.activeId, click: () => tabs.sleep(tid) },
        { type: 'separator' },
        { label: tr ? 'Diğer sekmeleri kapat' : 'Close other tabs', click: () => tabs.closeOthers(tid) },
        { label: tr ? 'Sağdaki sekmeleri kapat' : 'Close tabs to the right', click: () => tabs.closeToRight(tid) },
        { label: tr ? 'Kapat' : 'Close', click: () => tabs.close(tid) },
        { type: 'separator' },
        { label: tr ? 'Kapatılan sekmeyi geri aç' : 'Reopen closed tab', click: () => tabs.reopenClosed() },
        { label: tr ? 'Yinelenen sekmeleri kapat' : 'Close duplicate tabs', click: () => runAction('tab.closeDuplicates') },
      ]).popup({ window: win });
    },
    'groups.update': (id: unknown, patch: unknown) => tabs.updateGroup(str(id, 100), (patch ?? {}) as object),
    'groups.menu': (id: unknown) => {
      const gid = str(id, 100);
      const g = tabs.groupList().find(x => x.id === gid);
      if (!g) return;
      const tr = settings.get('general.language') === 'tr';
      const colorNames: Record<string, [string, string]> = { blue: ['Mavi', 'Blue'], red: ['Kırmızı', 'Red'], yellow: ['Sarı', 'Yellow'], green: ['Yeşil', 'Green'], pink: ['Pembe', 'Pink'], purple: ['Mor', 'Purple'], cyan: ['Camgöbeği', 'Cyan'], orange: ['Turuncu', 'Orange'], grey: ['Gri', 'Grey'] };
      Menu.buildFromTemplate([
        { label: tr ? 'Yeniden adlandır' : 'Rename', click: () => send('ui:group-rename', gid) },
        { label: tr ? 'Renk' : 'Color', submenu: GROUP_COLORS.map(c => ({ label: colorNames[c][tr ? 0 : 1], type: 'radio' as const, checked: g.color === c, click: () => tabs.updateGroup(gid, { color: c }) })) },
        { label: g.collapsed ? (tr ? 'Genişlet' : 'Expand') : (tr ? 'Daralt' : 'Collapse'), click: () => tabs.updateGroup(gid, { collapsed: !g.collapsed }) },
        { label: tr ? 'Gruba yeni sekme' : 'New tab in group', click: () => tabs.create(NEWTAB_URL, { groupId: gid }) },
        { type: 'separator' },
        { label: tr ? 'Grubu çöz' : 'Ungroup', click: () => tabs.ungroup(gid) },
        { label: tr ? 'Grubu kapat' : 'Close group', click: () => tabs.closeGroup(gid) },
      ]).popup({ window: win });
    },
    'groups.create': (tabId: unknown, name: unknown) => tabs.createGroup(num(tabId), str(name, 60)),
    'groups.add': (tabId: unknown, gid: unknown) => tabs.addToGroup(num(tabId), str(gid, 100)),
    'split.open': (tabId: unknown) => tabs.splitWith(num(tabId) || undefined),
    'split.ratio': (r: unknown) => tabs.setSplitRatio(num(r)),
    'split.close': () => tabs.unsplit(),
    'split.swap': () => tabs.swapSplit(),
    'toolbar.menu': () => {
      const tr = settings.get('general.language') === 'tr';
      Menu.buildFromTemplate([
        { label: tr ? 'Araç çubuğunu düzenle' : 'Customize toolbar', click: () => send('ui:customize') },
        { label: tr ? 'Yer imleri çubuğunu göster' : 'Show bookmarks bar', type: 'checkbox', checked: settings.get<boolean>('appearance.showBookmarksBar'), click: () => runAction('ui.toggleBookmarksBar') },
        { label: tr ? 'Dikey sekmeler' : 'Vertical tabs', type: 'checkbox', checked: settings.get('tabs.layout') === 'vertical', click: () => settings.set('tabs.layout', settings.get('tabs.layout') === 'vertical' ? 'horizontal' : 'vertical') },
      ]).popup({ window: win });
    },
    'nav.go': (input: unknown) => tabs.navigate(str(input)),
    'nav.goNewTab': (input: unknown) => tabs.create(resolveInput(str(input), filtersFromSettings(settings.all())).url, { afterId: tabs.active()?.id }),
    'clipboard.write': (text: unknown) => clipboard.writeText(str(text, 10000)),
    // A1: the filter bar over a results page.
    'search.pick': (key: unknown, x: unknown, y: unknown) => {
      const values = SEARCH_CHOICES[str(key, 40)];
      if (!values) return;
      const tr = settings.get('general.language') === 'tr';
      Menu.buildFromTemplate([
        ...values.map(([v, a, b]) => ({ label: tr ? a : b, type: 'radio' as const, checked: settings.get(str(key)) === v, click: () => {
          if (key === 'search.time') for (const k of ['search.dateFrom', 'search.dateTo']) if (settings.get(k)) settings.reset(k);
          settings.set(str(key), v);
        } })),
        ...(key === 'search.time' ? [{ type: 'separator' as const }, { label: tr ? 'İki tarih arası…' : 'Date range…', click: () => void tabs.create('zelvo://settings/#search/search.dateFrom') }] : []),
      ]).popup({ window: win, x: Math.round(num(x)), y: Math.round(num(y)) });
    },
    'search.site': (host: unknown) => tabs.onResultSite?.('only', splitList(str(host, 300))[0] ?? ''),
    'search.words': (exact: unknown, without: unknown, title: unknown) => {
      const url = withWords(tabs.activeContents()?.getURL() ?? '', { exact: str(exact, 300), without: str(without, 300), title: str(title, 300) });
      if (url) tabs.navigate(url);
      return !!url;
    },
    'search.clear': () => { for (const k of SET_KEYS) settings.reset(k); },
    'search.menu': (x: unknown, y: unknown) => {
      const tr = settings.get('general.language') === 'tr';
      const radio = (key: string, values: [string, string, string][]) => values.map(([v, a, b]) => ({ label: tr ? a : b, type: 'radio' as const, checked: settings.get(key) === v, click: () => settings.set(key, v) }));
      Menu.buildFromTemplate([
        { label: tr ? 'Arama modu' : 'Search mode', enabled: false },
        ...radio('search.mode', [...Object.keys(parseCustomModes(settings.get('search.custom'))).map(n => [`c:${n}`, n, n] as [string, string, string]), ['none', 'Genel', 'General'], ['lesson', 'Okul', 'School'], ['work', 'İş', 'Work'], ['code', 'Kod', 'Code'], ['shopping', 'Alışveriş', 'Shopping'], ['academic', 'Akademik (Scholar)', 'Academic (Scholar)']]),
        { type: 'separator' },
        { label: tr ? 'Tarih' : 'Date', submenu: radio('search.time', SEARCH_CHOICES['search.time']) },
        { label: tr ? 'İki tarih arası…' : 'Date range…', type: 'checkbox', checked: !!(settings.get('search.dateFrom') || settings.get('search.dateTo')), click: () => tabs.openInActiveOrNew('zelvo://settings/#search') },
        { label: tr ? 'Dil' : 'Language', submenu: radio('search.lang', SEARCH_LANGS) },
        { label: tr ? 'Ülke' : 'Country', submenu: radio('search.country', SEARCH_COUNTRIES) },
        { label: tr ? 'Dosya türü' : 'File type', submenu: radio('search.filetype', SEARCH_CHOICES['search.filetype']) },
        { type: 'separator' },
        { label: tr ? 'Filtre setleri' : 'Filter sets', submenu: [
          ...parseSets(settings.get('search.sets')).map(set => ({ label: set.name.replace(/&/g, '&&'), click: () => { for (const k of SET_KEYS) settings.set(k, set.values[k]); } })),
          ...(parseSets(settings.get('search.sets')).length ? [{ type: 'separator' as const }] : []),
          { label: tr ? 'Şimdiki filtreleri kaydet' : 'Save current filters', click: () => settings.set('search.sets', saveSet(settings.get('search.sets'), describeFilters(settings.all(), tr), settings.all())) },
          { label: tr ? 'Setleri yönet…' : 'Manage sets…', click: () => tabs.openInActiveOrNew('zelvo://settings/#search') },
        ] },
        { label: tr ? 'Filtreleri temizle' : 'Clear filters', click: () => { for (const k of SET_KEYS) settings.reset(k); } },
        { type: 'separator' },
        { label: tr ? 'Bu siteyi kara listeye ekle' : 'Blacklist this site', enabled: /^https?:/.test(tabs.active()?.state.url ?? ''), click: () => {
          const host = new URL(tabs.active()!.state.url).hostname.replace(/^www\./, '');
          const cur = settings.get<string>('search.blacklist');
          if (!cur.split(/[,\s]+/).includes(host)) settings.set('search.blacklist', cur ? cur + ', ' + host : host);
        } },
        { label: tr ? 'Arama ayarları…' : 'Search settings…', click: () => tabs.openInActiveOrNew('zelvo://settings/#search') },
      ]).popup({ window: win, x: Math.round(num(x)), y: Math.round(num(y)) });
    },
    'nav.back': () => tabs.back(),
    'nav.forward': () => tabs.forward(),
    'nav.reload': () => tabs.reload(),
    'nav.stop': () => tabs.stop(),
    'action': (name: unknown, picked: unknown) => {
      if (picked === true) menuUse.note(str(name, 100));
      runAction(str(name, 100));
    },
    'layout.bounds': (r: Rect) => tabs.setBounds({ x: num(r?.x), y: num(r?.y), width: num(r?.width), height: num(r?.height) }),
    'layout.freeze': () => tabs.freeze(),
    'layout.unfreeze': () => tabs.unfreeze(),
    'suggest': (q: unknown): Suggestion[] => {
      const query = str(q, 500).trim();
      if (!query) return [];
      const out: Suggestion[] = [];
      const filters = filtersFromSettings(settings.all());
      if (settings.get<boolean>('search.calculator')) {
        const ans = quickAnswer(query);
        if (ans) out.push({ type: 'calc', url: '', title: ans });
      }
      const sharing = settings.get<boolean>('privacy.shareMode');
      for (const t of sharing ? [] : searches.match(query, 3)) out.push({ type: 'search', url: googleSearchUrl(t, filters), title: t });
      const resolved = resolveInput(query, filters);
      if (resolved.kind === 'url') out.push({ type: 'url', url: resolved.url, title: resolved.url });
      out.push({ type: 'search', url: googleSearchUrl(query, filters), title: query });
      const seen = new Set(out.map(s => s.url));
      const lq = query.toLowerCase();
      for (const b of sharing ? [] : bookmarks.list(query).slice(0, 3)) {
        if (!seen.has(b.url)) { seen.add(b.url); out.push({ type: 'bookmark', url: b.url, title: b.title }); }
      }
      for (const h of sharing ? [] : history.suggest(lq, 6)) {
        if (!seen.has(h.url)) { seen.add(h.url); out.push({ type: 'history', url: h.url, title: h.title }); }
      }
      // A strong history match beats the plain search row.
      return out.slice(0, 8);
    },
    'bookmarks.bar': () => bookmarks.list().slice(0, 60),
    'bookmarks.isBookmarked': (url: unknown) => !!bookmarks.find(str(url)),
    'bookmarks.open': (url: unknown, newTab: unknown) => {
      const u = str(url);
      if (!/^(https?|file|zelvo):/.test(u)) return;
      if (newTab) tabs.create(u, { active: false, afterId: tabs.active()?.id });
      else tabs.navigate(u);
    },
    'find': (text: unknown, forward: unknown, next: unknown) => tabs.find(str(text, 1000), forward !== false, !!next),
    'find.stop': () => { tabs.stopFind(); clearWords(); },
    'find.words': (text: unknown, step: unknown, only: unknown) => {
      const wc = tabs.activeContents();
      return wc ? findWords(wc, str(text, 500), Math.sign(num(step)), Math.round(num(only))) : null;
    },
    'menu.main': (x: unknown, y: unknown) => {
      // `x` is the right edge of the button. Where the menu would not fit to the right, Windows opens it
      // leftwards from the point given, so the edge itself is given; otherwise it starts a menu's width before.
      const b = win.getContentBounds();
      const area = screen.getDisplayMatching(b).workArea;
      const left = area.x + area.width - (b.x + num(x)) < 200 ? num(x) : num(x) - 260;
      const tr = settings.get('general.language') === 'tr';
      const z = Math.round((tabs.active()?.state.zoom ?? 1) * 100);
      type Item = Electron.MenuItemConstructorOptions;
      const it = (t: string, e: string, action: string, accelerator?: string, more: Item = {}): Item => ({ label: tr ? t : e, accelerator, click: () => { menuUse.note(action); runAction(action); }, ...more });
      const byAction = new Map<string, Item>();
      // Everything below the short part: found again among the most used ones on top.
      const tool = (...a: Parameters<typeof it>): Item => {
        const item = it(...a);
        if (item.visible !== false && item.enabled !== false) byAction.set(a[2], item);
        return item;
      };
      const sub = (t: string, e: string, submenu: Item[], more: Item = {}): Item => ({ label: tr ? t : e, submenu, ...more });
      const line: Item = { type: 'separator' };
      const closed = tabs.recentlyClosed().slice(0, 12);
      const url = tabs.activeContents()?.getURL() ?? '';
      const isPdf = /\.pdf($|[?#])/i.test(url);
      const flip = (t: string, e: string, checked: boolean, click: () => void): Item => ({ label: tr ? t : e, type: 'checkbox', checked, click });
      const vertical = settings.get('tabs.layout') === 'vertical';
      const forceDark = settings.get<boolean>('appearance.forceDark');
      const all = [
        sub('Sekmeler ve pencereler', 'Tabs and windows', [
          tool('Kapatılan sekmeyi geri aç', 'Reopen closed tab', 'tab.reopen', 'Ctrl+Shift+T'),
          sub('Son kapatılanlar', 'Recently closed', closed.map(u => ({ label: (u.length > 60 ? u.slice(0, 60) + '…' : u).replace(/&/g, '&&'), click: () => tabs.create(u) })), { enabled: closed.length > 0 }),
          tool('Kapatılan pencereyi geri aç', 'Reopen closed window', 'window.reopen'),
          tool('Misafir penceresi', 'Guest window', 'window.guest'),
          { label: tr ? 'Oturumlar' : 'Sessions', click: () => tabs.openInternal('sessions') },
          line,
          tool('Bölünmüş ekran', 'Split view', 'split.toggle', 'Ctrl+Shift+S'),
          tool('Bölünmüş ekrana sayfa ekle', 'Add a page to split view', 'split.add'),
          flip('Dikey sekmeler', 'Vertical tabs', vertical, () => settings.set('tabs.layout', vertical ? 'horizontal' : 'vertical')),
          line,
          tool('Aynı siteden olanları grupla', 'Group tabs by site', 'tabs.groupBySite'),
          tool('Siteye göre sırala', 'Sort by site', 'tabs.sortSite'),
          tool('Ada göre sırala', 'Sort by title', 'tabs.sortTitle'),
          tool('Yinelenen sekmeleri kapat', 'Close duplicate tabs', 'tab.closeDuplicates'),
        ]),
        sub('Bu sayfa', 'This page', [
          tool('Sayfayı farklı kaydet…', 'Save page as…', 'page.save', 'Ctrl+S'),
          tool('PDF olarak kaydet…', 'Save as PDF…', 'page.savePdf'),
          tool('Ekran görüntüsü: görünen alan', 'Screenshot: visible area', 'page.screenshot'),
          tool('Ekran görüntüsü: tüm sayfa', 'Screenshot: full page', 'page.screenshotFull', 'Ctrl+Shift+X'),
          tool('Tabloda ara, sırala, süz', 'Search, sort and filter table', 'page.tableFilter'),
          tool('Tabloyu CSV olarak kaydet', 'Save table as CSV', 'page.table'),
          tool('Telefona gönder (QR kod)', 'Send to phone (QR code)', 'page.qr'),
          line,
          tool('Okuma modu', 'Reader mode', 'page.reader', 'Alt+R'),
          tool('Büyüteç', 'Magnifier', 'page.magnifier'),
          tool('Otomatik kaydır', 'Auto scroll', 'page.autoScroll'),
          tool('Seçme ve kopyalamayı aç', 'Allow select and copy', 'page.unlock'),
          tool('Sayfadan öğe gizle…', 'Hide a page element…', 'page.hideElement'),
          line,
          tool('Yapışkan not ekle', 'Add a sticky note', 'page.sticky'),
          tool('Üzerine çiz (PDF, görsel, sayfa)', 'Draw on it (PDF, image, page)', 'page.annotate'),
          tool('Kaynakça yaz (APA)', 'Cite it (APA)', 'page.cite'),
          tool('Şifreyi doldur', 'Fill password', 'page.fillPassword'),
          tool('İki adımlı giriş kodunu kopyala', 'Copy the two-step code', 'page.copyCode'),
          line,
          tool('Cetvel', 'Ruler', 'page.ruler'),
          tool('Renk damlalığı', 'Colour picker', 'tool.picker'),
          tool('Sayfadaki QR kodu oku', 'Read a QR code on it', 'tool.qr'),
          ...(isPdf ? [
            line,
            tool('PDF: bu sayfaya yer imi ekle/kaldır', 'PDF: bookmark this page', 'pdf.mark'),
            sub('PDF yer imleri', 'PDF bookmarks', pdf.marks(url).map(p => ({ label: (tr ? 'Sayfa ' : 'Page ') + (p + 1), click: () => pdf.goTo(tabs.activeContents()!, p) })), { enabled: pdf.marks(url).length > 0 }),
          ] : []),
        ]),
        sub('Site uygulamaları', 'Site apps', [
          tool('Bu siteyi uygulama olarak kur…', 'Install this site as an app…', 'page.install'),
          ...(apps.list().length ? [line] : []),
          ...apps.list().map(a => sub(a.name.replace(/&/g, '&&'), a.name.replace(/&/g, '&&'), [
            { label: tr ? 'Aç' : 'Open', click: () => apps.launch(a.id) },
            { label: tr ? 'Kaldır' : 'Remove', click: () => void apps.remove(a.id) },
          ])),
        ]),
        sub('Okuma ve takip', 'Read and watch', [
          tool('Okuma listesine ekle', 'Add to reading list', 'reading.add'),
          tool('Okuma listesi', 'Reading list', 'open.reading'),
          line,
          tool('Çevrimdışı okumaya kaydet', 'Save for offline reading', 'page.saveOffline'),
          tool('Çevrimdışı sayfalar', 'Offline pages', 'open.offline'),
          line,
          tool('Bu sayfayı takip et', 'Watch this page', 'page.watch'),
          tool('Sayfa takipçisi', 'Page watcher', 'open.watch'),
          tool('RSS okuyucu', 'RSS reader', 'open.rss'),
          line,
          tool('Araştırma panosu', 'Research board', 'open.board'),
          tool('Bilgi kartları', 'Study cards', 'open.cards'),
        ]),
        sub('Video ve ses', 'Video and audio', [
          { label: tr ? 'Mini oynatıcı' : 'Mini player', click: () => send('ui:player') },
          tool('Sinema modu', 'Cinema mode', 'page.cinema'),
          tool('Videodan ekran görüntüsü', 'Video screenshot', 'video.shot'),
          tool('Sekmeyi video olarak kaydet', 'Record the tab as video', 'tab.record'),
          line,
          sub('Medya', 'Media', tabs.active() ? tabs.mediaMenu(tabs.active()!.id) : [], { enabled: !!tabs.active() }),
        ]),
        sub('Araçlar', 'Tools', [
          tool('Yan panel', 'Side panel', 'panel.toggle', 'Ctrl+Shift+E', { visible: settings.get<boolean>('panel.enabled') }),
          tool('Odak modu', 'Focus mode', 'focus.toggle', 'F10'),
          tool('Ekran paylaşımı modu', 'Screen sharing mode', 'ui.share', 'Ctrl+Shift+H'),
          line,
          tool('Pano geçmişi', 'Clipboard history', 'open.clipboard'),
          tool('Zamanlayıcı ve alarm', 'Timers and alarms', 'open.timers'),
          tool('Karşılaştır ve dönüştür', 'Compare and convert', 'open.convert'),
          tool('Telefon ve bilgisayarla paylaş', 'Share with devices', 'open.share'),
          tool(recorder.recording ? 'Otomasyon: kaydı bitir' : 'Otomasyon: kaydı başlat', recorder.recording ? 'Automation: stop recording' : 'Automation: start recording', 'macro.record'),
          tool('Otomasyonlar', 'Automations', 'open.macros'),
          line,
          tool('Görev yöneticisi', 'Task manager', 'open.tasks', 'Shift+Escape'),
          tool('PDF birleştir, böl, döndür', 'Merge, split, rotate PDFs', 'open.pdftools'),
          tool('Kod ve metin araçları', 'Code and text tools', 'open.kit'),
          tool('Geliştirici araçları', 'Developer tools', 'app.devtools', 'F12', { enabled: settings.get<boolean>('advanced.devtools') }),
          tool('Dosya aç…', 'Open file…', 'file.open'),
          line,
          tool('İstatistikler', 'Statistics', 'open.stats'),
          tool('Rozetlerim', 'My badges', 'open.badges'),
          tool('Oyunlar', 'Games', 'open.games'),
        ]),
        sub('Gizlilik', 'Privacy', [
          tool('Son 1 saati sil…', 'Wipe the last hour…', 'privacy.lastHour', 'Ctrl+Shift+Delete'),
          { label: tr ? (lock.hasPassword() ? 'Açılış şifresini değiştir…' : "Zelvo'ya şifre koy…") : (lock.hasPassword() ? 'Change start password…' : 'Set a password for Zelvo…'), click: () => tabs.openInActiveOrNew('zelvo://settings/#privacy/privacy.lockEnabled') },
        ]),
      ];
      const often = menuUse.top(a => byAction.has(a), 4).map(a => byAction.get(a)!);
      Menu.buildFromTemplate([
        it('Yeni sekme', 'New tab', 'tab.new', 'Ctrl+T'),
        it('Yeni pencere', 'New window', 'window.new', 'Ctrl+N'),
        it('Yeni gizli sekme', 'New private tab', 'tab.newPrivate', 'Ctrl+Shift+N', { visible: settings.get<boolean>('tabs.private') }),
        line,
        it('Geçmiş', 'History', 'open.history', 'Ctrl+H'),
        it('İndirmeler', 'Downloads', 'open.downloads', 'Ctrl+J'),
        it('Yer imleri', 'Bookmarks', 'open.bookmarks', 'Ctrl+Shift+O'),
        it('Şifreler', 'Passwords', 'open.passwords'),
        line,
        ...(often.length ? [{ label: tr ? 'Sık kullandıkların' : 'Used often', enabled: false }, ...often, line] : []),
        sub(`Yakınlaştırma ve görünüm (%${z})`, `Zoom and view (${z}%)`, [
          it('Yakınlaştır', 'Zoom in', 'zoom.in', 'Ctrl+='),
          it('Uzaklaştır', 'Zoom out', 'zoom.out', 'Ctrl+-'),
          it('Gerçek boyut', 'Actual size', 'zoom.reset', 'Ctrl+0'),
          it('Tam ekran', 'Full screen', 'app.fullscreen', 'F11'),
          line,
          flip('Sitelere zorla karanlık mod', 'Force dark mode on sites', forceDark, () => settings.set('appearance.forceDark', !forceDark)),
        ]),
        it('Sayfada bul…', 'Find in page…', 'ui.find', 'Ctrl+F'),
        it('Yazdır…', 'Print…', 'page.print', 'Ctrl+P'),
        line,
        { label: tr ? 'Bütün araçlarda ara…' : 'Search all tools…', accelerator: 'Ctrl+K', visible: settings.get<boolean>('general.commandBar'), click: () => runAction('ui.command') },
        sub('Bütün araçlar', 'All tools', all),
        it("Zelvo'yu kilitle", 'Lock Zelvo', 'app.lock', 'Ctrl+Shift+L', { visible: lock.active() }),
        line,
        { label: ((tr ? 'Profil: ' : 'Profile: ') + currentProfile().name).replace(/&/g, '&&'), submenu: [
          ...listProfiles().map(p => ({ label: p.name.replace(/&/g, '&&'), type: 'radio' as const, checked: p.id === currentProfile().id, click: () => { if (p.id !== currentProfile().id) openProfile(p.id); } })),
          line,
          { label: tr ? 'Profilleri yönet…' : 'Manage profiles…', click: () => tabs.openInternal('settings', '#data') },
          it('Başka bilgisayara taşı', 'Move to another computer', 'open.transfer'),
        ] },
        it('Ayarlar', 'Settings', 'open.settings', 'Ctrl+,'),
        sub('Yardım', 'Help', [
          it('Neler yeni', "What's new", 'open.whatsnew'),
          it('Kısayol listesi', 'Shortcut list', 'open.shortcuts'),
          it('Sorun bildir…', 'Report a problem…', 'app.report'),
          it('Zelvo hakkında', 'About Zelvo', 'open.about'),
        ]),
        line,
        it('Çıkış', 'Exit', 'app.quit', 'Ctrl+Shift+Q'),
      ]).popup({ window: win, x: Math.round(left), y: Math.round(num(y)) });
    },
    'settings.set': (key: unknown, value: unknown) => settings.set(str(key, 100), value),
    'lock.unlock': (pw: unknown) => lock.unlock(str(pw, 1000)),
    'lock.hasCode': () => lock.hasCode(),
    'lock.recover': (code: unknown) => lock.recover(str(code, 100)),
    // Only from the lock screen, and only after a yes in a system dialog.
    'lock.wipe': () => lock.locked && askReset(win),
    'panel.apps': () => panelApps(),
    'panel.show': (id: unknown, r: Rect) => panel.show(str(id, 2000), { x: num(r?.x), y: num(r?.y), width: num(r?.width), height: num(r?.height) }),
    'panel.hide': () => panel.hide(),
    'panel.reload': () => panel.reload(),
    'panel.width': (w: unknown) => settings.set('panel.width', Math.round(num(w))),
    'focus.toggle': () => focus.toggle(),
    'tabs.memory': (id: unknown) => (settings.get<boolean>('tabs.showMemory') ? tabs.memoryOf(num(id)) : 0),
    'media.set': (speed: unknown, volume: unknown) => {
      const t = tabs.active();
      if (t) tabs.setMedia(t.id, { speed: typeof speed === 'number' ? speed : undefined, volume: typeof volume === 'number' ? volume : undefined });
    },
    'command.search': (q: unknown, onlyTabs: unknown, only: unknown) => {
      const found = findOwn(str(q, 300), str(only, 20), settings.get<boolean>('privacy.shareMode'));
      if (only) return { tabs: only === 'tab' ? tabs.allStates().filter(x => wordsIn(str(q, 300), x.title, x.url)).slice(0, 100).map(x => ({ id: x.id, title: x.title, url: x.url, private: x.private })) : [], items: [], pages: [], settings: [], found };
      const query = str(q, 300).trim();
      const lq = query.toLocaleLowerCase('tr');
      const lang = settings.get<Lang>('general.language');
      // S2: the tab search lists every tab, in every workspace.
      const tabsHit = (onlyTabs ? tabs.allStates() : tabs.snapshot().tabs).filter(x => !lq || x.title.toLocaleLowerCase('tr').includes(lq) || x.url.toLowerCase().includes(lq)).slice(0, onlyTabs ? 100 : 8)
        .map(x => ({ id: x.id, title: x.title, url: x.url, private: x.private }));
      if (!query || onlyTabs) return { tabs: tabsHit, items: [], pages: [], settings: [], found: [] };
      const items: Suggestion[] = [];
      const seen = new Set<string>();
      // D3: nothing from the past is listed while the screen is shared.
      const sharing = settings.get<boolean>('privacy.shareMode');
      for (const b of sharing ? [] : bookmarks.list(query).slice(0, 5)) if (!seen.has(b.url)) { seen.add(b.url); items.push({ type: 'bookmark', url: b.url, title: b.title }); }
      for (const u of sharing ? [] : tabs.recentlyClosed().filter(u => u.toLowerCase().includes(lq)).slice(0, 4)) if (!seen.has(u)) { seen.add(u); items.push({ type: 'history', url: u, title: (lang === 'en' ? 'Closed tab: ' : 'Kapatılan sekme: ') + u }); }
      for (const h of sharing ? [] : history.suggest(lq, 6)) if (!seen.has(h.url)) { seen.add(h.url); items.push({ type: 'history', url: h.url, title: h.title }); }
      const pages = !sharing && query.length >= 3 ? fulltext.search(query, 6).filter(p => !seen.has(p.url)) : [];
      const sets = query.length >= 2 ? searchSettings(query, lang).slice(0, 5).map(d => ({ key: d.key, label: d[lang].label, category: d.category, ...(d.type === 'boolean' ? { on: settings.get<boolean>(d.key) } : {}) })) : [];
      return { tabs: tabsHit, items, pages, settings: sets, found };
    },
    'nav.open': (url: unknown, newTab: unknown) => {
      const u = str(url);
      if (!/^(https?|file|zelvo):/.test(u)) return;
      if (newTab) tabs.create(u, { afterId: tabs.active()?.id });
      else tabs.navigate(u);
    },
    'adblock.menu': (x: unknown, y: unknown) => {
      const tr = settings.get('general.language') === 'tr';
      const t = tabs.active();
      const host = t && /^https?:/.test(t.state.url) ? new URL(t.state.url).hostname : '';
      const on = settings.get<boolean>('privacy.adblock') || settings.get<boolean>('privacy.trackers');
      const siteOff = host ? adblock.isSiteAllowed(host) : false;
      Menu.buildFromTemplate([
        { label: tr ? `Bu sayfada ${t?.state.blocked ?? 0} istek engellendi` : `${t?.state.blocked ?? 0} requests blocked on this page`, enabled: false },
        { type: 'separator' },
        { label: tr ? 'Gizlilik raporu' : 'Privacy report', enabled: !!host, click: () => void siteReport(win.getContentSize()[0] - 360, num(y)) },
        { label: tr ? 'Bu sitede engelleyici açık' : 'Blocking on for this site', type: 'checkbox', checked: on && !siteOff, enabled: on && !!host, click: () => runAction('adblock.toggleSite') },
        { label: tr ? 'Reklamları engelle' : 'Block ads', type: 'checkbox', checked: settings.get<boolean>('privacy.adblock'), click: () => settings.set('privacy.adblock', !settings.get<boolean>('privacy.adblock')) },
        { label: tr ? 'İzleyicileri engelle' : 'Block trackers', type: 'checkbox', checked: settings.get<boolean>('privacy.trackers'), click: () => settings.set('privacy.trackers', !settings.get<boolean>('privacy.trackers')) },
        { type: 'separator' },
        { label: tr ? 'Gizlilik ayarları…' : 'Privacy settings…', click: () => tabs.openInActiveOrNew('zelvo://settings/#privacy') },
      ]).popup({ window: win, x: Math.round(num(x)), y: Math.round(num(y)) });
    },
  };

  const LOCKED_OK = new Set(['ready', 'lock.unlock', 'lock.hasCode', 'lock.recover', 'lock.wipe', 'layout.bounds', 'layout.unfreeze', 'settings.set']);
  // ---------------------------------------------------------------- Internal pages API (zelvo://)
  const internalApi: Record<string, Handler> = {
    'settings.all': () => settings.all(),
    'settings.schema': () => ({ settings: SETTINGS, categories: CATEGORIES }),
    'settings.set': (key: unknown, value: unknown) => settings.set(str(key, 100), value),
    'settings.reset': (key?: unknown) => settings.reset(typeof key === 'string' ? key : undefined),
    'bg.builtin': () => listBuiltin(),
    'bg.custom': () => listCustom(),
    'bg.add': async () => {
      const added = await addCustom(win);
      if (added.length) {
        settings.set('background.custom', added[0]);
        settings.set('background.source', 'custom');
      }
      return added;
    },
    'bg.remove': (id: unknown) => {
      removeCustom(str(id, 200));
      if (settings.get('background.custom') === id) settings.set('background.custom', '');
    },
    'history.list': (q: unknown, offset: unknown, from: unknown, to: unknown, site: unknown) => history.list(str(q, 500), num(offset), 200, num(from), num(to), str(site, 300)),
    'searches.top': () => searches.top(60),
    'searches.remove': (q: unknown) => searches.remove(str(q, 300)),
    'searches.clear': () => searches.clear(),
    'history.top': () => history.topSites(30),
    'reading.list': () => readingList.list(),
    'reading.tag': (url: unknown, tag: unknown) => readingList.setTag(str(url), str(tag, 40)),
    'reading.toggle': (url: unknown) => readingList.toggle(str(url)),
    'reading.remove': (url: unknown) => readingList.remove(str(url)),
    'downloads.all': (what: unknown) => {
      for (const d of downloads.list()) {
        if (what === 'pause' && d.state === 'progressing') downloads.pause(d.id);
        if (what === 'resume' && (d.state === 'paused' || (d.state === 'interrupted' && d.canResume))) downloads.resume(d.id);
      }
    },
    'history.remove': (id: unknown) => history.remove(num(id)),
    'history.clear': (sinceMs: unknown) => {
      history.clear(num(sinceMs) || undefined);
      if (!num(sinceMs)) fulltext.clear();
    },
    'history.fulltext': (q: unknown) => fulltext.search(str(q, 500), 50),
    'fulltext.count': () => fulltext.count(),
    'fulltext.clear': () => fulltext.clear(),
    'lock.status': () => ({ hasPassword: lock.hasPassword(), active: lock.active(), encrypted: lock.encrypted() }),
    'lock.encrypt': (pw: unknown) => lock.encrypt(str(pw, 1000)),
    'lock.decrypt': (pw: unknown) => lock.decrypt(str(pw, 1000)),
    'lock.setPassword': (cur: unknown, next: unknown) => lock.setPassword(str(cur, 1000), str(next, 1000)),
    'lock.now': () => runAction('app.lock'),
    'permissions.list': () => permissions.list(),
    'permissions.remove': (origin: unknown, perm: unknown) => permissions.remove(str(origin, 500), typeof perm === 'string' ? perm : undefined),
    'permissions.clear': () => permissions.clear(),
    'cookies.list': async () => {
      const count = new Map<string, number>();
      for (const ses of userSessions()) for (const c of await ses.cookies.get({})) {
        const domain = (c.domain ?? '').replace(/^\./, '');
        count.set(domain, (count.get(domain) ?? 0) + 1);
      }
      return [...count].map(([domain, n]) => ({ domain, n })).sort((a, b) => a.domain.localeCompare(b.domain));
    },
    'cookies.remove': async (domain: unknown) => {
      const d = str(domain, 300);
      for (const ses of userSessions()) {
        for (const c of await ses.cookies.get({})) {
          const host = (c.domain ?? '').replace(/^\./, '');
          if (host === d) await ses.cookies.remove(`http${c.secure ? 's' : ''}://${host}${c.path ?? '/'}`, c.name);
        }
        for (const origin of [`https://${d}`, `http://${d}`]) await ses.clearStorageData({ origin });
      }
    },
    'tasks.list': () => {
      const all = app.getAppMetrics();
      const tabPids = new Set(tabs.tasks().map(t => t.pid));
      const sum = (pred: (m: Electron.ProcessMetric) => boolean) => all.filter(pred).reduce((a, m) => ({ memory: a.memory + m.memory.workingSetSize * 1024, cpu: a.cpu + m.cpu.percentCPUUsage }), { memory: 0, cpu: 0 });
      return {
        tabs: tabs.tasks(),
        browser: sum(m => m.type === 'Browser'),
        gpu: sum(m => m.type === 'GPU'),
        other: sum(m => m.type !== 'Browser' && m.type !== 'GPU' && !tabPids.has(m.pid)),
        total: sum(() => true),
      };
    },
    'tasks.close': (id: unknown) => tabs.close(num(id)),
    'tasks.sleep': (id: unknown) => tabs.sleep(num(id)),
    'tasks.reload': (id: unknown) => tabs.reload(num(id)),
    'tasks.activate': (id: unknown) => tabs.activate(num(id)),
    'stats.data': () => stats.data(),
    'stats.clear': () => stats.clear(),
    'focus.state': () => focus.state(),
    'focus.stop': () => focus.stop(),
    'notes.list': () => notes.list(),
    'notes.export': async () => {
      const all = notes.list();
      if (!all.length) return false;
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'Zelvo-notlar.md'), filters: [{ name: 'Markdown', extensions: ['md'] }] });
      if (r.canceled || !r.filePath) return false;
      const text = all.map(n => `${n.body.trim()}\n\n_${new Date(n.updated).toLocaleString('tr-TR')}_`).join('\n\n---\n\n') + '\n';
      await fs.promises.writeFile(r.filePath, text, 'utf8');
      shell.showItemInFolder(r.filePath);
      return true;
    },
    'notes.create': (body: unknown) => notes.create(str(body ?? '', 200_000)),
    'notes.save': (id: unknown, body: unknown) => notes.save(str(id, 100), str(body, 200_000)),
    'notes.remove': (id: unknown) => notes.remove(str(id, 100)),
    'notes.pageLink': () => {
      const t = tabs.active()?.state;
      return t && /^https?:/.test(t.url) ? { title: t.title, url: t.url } : null;
    },
    'shot.get': (id: unknown) => getHandoff(str(id, 100)),
    'shot.save': (data: unknown, name: unknown) => saveImage(win, str(data, 200_000_000), str(name, 200)),
    'shot.copy': (data: unknown) => copyImage(str(data, 200_000_000)),
    'reader.get': (id: unknown) => getHandoff(str(id, 100)),
    'adblock.stats': () => adblock.stats(),
    'adblock.refresh': () => adblock.refresh(true),
    'bookmarks.list': (q: unknown) => bookmarks.list(str(q, 500)),
    'bookmarks.importHtml': async () => {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'HTML', extensions: ['html', 'htm'] }] });
      if (r.canceled || !r.filePaths[0]) return -1;
      return bookmarks.addMany(parseBookmarkHtml(fs.readFileSync(r.filePaths[0], 'utf8')).slice(0, 20000));
    },
    'bookmarks.exportHtml': async () => {
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'zelvo-yer-imleri.html'), filters: [{ name: 'HTML', extensions: ['html'] }] });
      if (r.canceled || !r.filePath) return false;
      fs.writeFileSync(r.filePath, toBookmarkHtml(bookmarks.list()));
      return true;
    },
    'import.sources': () => findProfiles().map(({ dir: _d, ...p }) => p),
    'import.run': async (id: unknown, what: unknown) => {
      const p = findProfiles().find(x => x.id === str(id, 300));
      if (!p) return { bookmarks: 0, history: 0, error: 'missing' };
      const w = (what ?? {}) as { bookmarks?: boolean; history?: boolean };
      return importProfile(p, { bookmarks: !!w.bookmarks, history: !!w.history });
    },
    'keymap.get': () => ({ shortcuts: keymap.shortcuts(), defaults: DEFAULT_SHORTCUTS, gestures: keymap.gestures(), defaultGestures: DEFAULT_GESTURES, labels: ACTION_LABELS }),
    'keymap.set': (action: unknown, keys: unknown) => keymap.setShortcut(str(action, 60), Array.isArray(keys) ? keys.map(k => str(k, 40)) : []),
    'keymap.reset': (action: unknown) => keymap.resetShortcut(str(action, 60)),
    'keymap.setGesture': (code: unknown, action: unknown) => keymap.setGesture(str(code, 6), str(action, 60)),
    'keymap.resetAll': () => keymap.resetAll(),
    'logs.export': async () => {
      const dir = logDir();
      let body = `Zelvo ${app.getVersion()} · Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · ${process.platform} ${os.release()} · ${settings.get('general.language')}\nExported ${new Date().toISOString()}\n`;
      try {
        for (const f of fs.readdirSync(dir).sort()) {
          const p = path.join(dir, f);
          if (!fs.statSync(p).isFile()) continue;
          const text = fs.readFileSync(p, 'utf8');
          body += `\n===== ${f} =====\n${text.slice(-200_000)}\n`;
        }
      } catch {
        body += '\n(no log files)\n';
      }
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'zelvo-hata-kaydi.txt'), filters: [{ name: 'Text', extensions: ['txt'] }] });
      if (r.canceled || !r.filePath) return false;
      await fs.promises.writeFile(r.filePath, body, 'utf8');
      shell.showItemInFolder(r.filePath);
      return true;
    },
    'app.report': () => runAction('app.report'),
    'logs.open': () => shell.openPath(logDir()),
    'default.status': () => isDefaultBrowser(),
    'default.make': () => makeDefault(),
    'annotate.image': () => annotate.current(),
    'annotate.save': (data: unknown) => annotate.save(win, str(data, 40_000_000)),
    'share.state': () => share.state(),
    'share.startPhone': () => share.startPhone(),
    'share.stopPhone': () => share.stopPhone(),
    'share.startSync': () => share.startSync(),
    'share.stopSync': () => share.stopSync(),
    'share.connect': (address: unknown, code: unknown) => share.connect(str(address, 40), str(code, 40)),
    'share.export': async (password: unknown) => {
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'zelvo.zelvosync'), filters: [{ name: 'Zelvo', extensions: ['zelvosync'] }] });
      if (r.canceled || !r.filePath) return null;
      share.exportFile(r.filePath, str(password, 200));
      return { ok: true };
    },
    'share.import': async (password: unknown) => {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Zelvo', extensions: ['zelvosync'] }] });
      return r.canceled || !r.filePaths[0] ? null : share.importFile(r.filePaths[0], str(password, 200));
    },
    'apps.list': () => apps.list().map(({ id, name, url }) => ({ id, name, url })),
    'apps.launch': (id: unknown) => apps.launch(str(id, 20)),
    'apps.remove': (id: unknown) => apps.remove(str(id, 20)),
    // C1: one file asks where to go, several go into one folder. Nothing is overwritten there.
    'pdf.save': async (files: unknown) => {
      const list = (Array.isArray(files) ? files : []).slice(0, 2000).filter(f => f?.data instanceof Uint8Array).map(f => ({ name: (str(f.name, 120).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').trim() || 'belge') + '.pdf', data: f.data as Uint8Array }));
      if (!list.length) return false;
      const quiet = !app.isPackaged && process.env.ZELVO_HIDDEN === '1';
      const docs = app.getPath('documents');
      if (list.length === 1) {
        const r = quiet ? { canceled: false, filePath: path.join(app.getPath('userData'), list[0].name) } : await dialog.showSaveDialog(win, { defaultPath: path.join(docs, list[0].name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
        if (r.canceled || !r.filePath) return false;
        await fs.promises.writeFile(r.filePath, list[0].data);
        if (!quiet) shell.showItemInFolder(r.filePath);
        return true;
      }
      const r = quiet ? { canceled: false, filePaths: [app.getPath('userData')] } : await dialog.showOpenDialog(win, { defaultPath: docs, properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return false;
      let last = '';
      for (const f of list) {
        last = path.join(r.filePaths[0], f.name);
        for (let n = 2; fs.existsSync(last); n++) last = path.join(r.filePaths[0], f.name.replace(/\.pdf$/, ` (${n}).pdf`));
        await fs.promises.writeFile(last, f.data, { flag: 'wx' });
      }
      if (!quiet) shell.showItemInFolder(last);
      return true;
    },
    'vault.state': () => vault.state(),
    'vault.create': (m: unknown) => vault.create(str(m, 200)),
    'vault.unlock': (m: unknown) => vault.unlock(str(m, 200)),
    'vault.lock': () => vault.lock(),
    'vault.importCsv': (text: unknown) => vault.importCsv(str(text, 5_000_000)),
    'vault.list': () => vault.list(),
    'vault.password': (id: unknown) => vault.password(str(id, 100)),
    'vault.put': (e: unknown) => {
      const o = (e ?? {}) as Record<string, unknown>;
      return vault.put({ id: str(o.id, 100), site: str(o.site, 300), username: str(o.username, 300), password: str(o.password, 500), note: str(o.note, 2000), totp: str(o.totp, 1000) });
    },
    'vault.remove': (id: unknown) => vault.remove(str(id, 100)),
    'vault.copy': (id: unknown) => vault.copy(str(id, 100)),
    'vault.code': (id: unknown, used: unknown) => vault.code(str(id, 100), used === true),
    'vault.checkLeaks': () => vault.checkLeaks(),
    'vault.generate': () => vault.generate(),
    'rss.sources': () => rss.sources(),
    'rss.add': (url: unknown) => rss.add(str(url)),
    'rss.remove': (url: unknown) => rss.remove(str(url)),
    'rss.items': () => rss.items(),
    'offline.list': () => offline.list(),
    'offline.remove': (id: unknown) => offline.remove(str(id, 40)),
    'offline.open': (id: unknown) => {
      const u = offline.fileUrl(str(id, 40));
      if (u) tabs.create(u, { active: true });
    },
    'timer.list': () => timers.list(),
    'timer.add': (kind: unknown, label: unknown, value: unknown) => timers.add(str(kind, 20), str(label, 80), str(value, 10)),
    'timer.toggle': (id: unknown) => timers.toggle(str(id, 100)),
    'timer.remove': (id: unknown) => timers.remove(str(id, 100)),
    'ext.list': () => extensions.list(),
    'ext.install': () => extensions.install(win),
    'ext.toggle': (id: unknown, on: unknown) => extensions.toggle(str(id, 40), on === true),
    'ext.remove': (id: unknown) => extensions.remove(str(id, 40)),
    'macro.list': () => recorder.list(),
    'macro.rename': (id: unknown, name: unknown) => recorder.rename(str(id, 100), str(name, 80)),
    'macro.remove': (id: unknown) => recorder.remove(str(id, 100)),
    'macro.run': async (id: unknown) => {
      const tr = settings.get('general.language') === 'tr';
      tabs.create('about:blank', { active: true });
      const wc = tabs.activeContents();
      if (!wc) return;
      const failed = await recorder.run(str(id, 100), wc);
      if (!ui.isDestroyed()) ui.send('ui:toast', failed === 0 ? (tr ? 'Otomasyon tamamlandı.' : 'Automation finished.') : (tr ? `Otomasyon ${failed}. adımda durdu.` : `Automation stopped at step ${failed}.`));
    },
    'board.list': () => boards.list(),
    'board.create': (name: unknown) => boards.create(str(name, 60)),
    'board.rename': (id: unknown, name: unknown) => boards.rename(str(id, 100), str(name, 60)),
    'board.remove': (id: unknown) => boards.remove(str(id, 100)),
    'board.addCard': (id: unknown, card: unknown) => boards.addCard(str(id, 100), (card ?? {}) as object),
    'board.updateCard': (id: unknown, card: unknown, patch: unknown) => boards.updateCard(str(id, 100), str(card, 100), (patch ?? {}) as object),
    'board.removeCard': (id: unknown, card: unknown) => boards.removeCard(str(id, 100), str(card, 100)),
    'board.export': async (id: unknown) => {
      const b = boards.list().find(x => x.id === str(id, 100));
      if (!b) return false;
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), b.name.replace(/[\\/:*?"<>|]/g, '-') + '.md'), filters: [{ name: 'Markdown', extensions: ['md'] }] });
      if (r.canceled || !r.filePath) return false;
      fs.writeFileSync(r.filePath, boardToMarkdown(b.name, b.cards));
      return true;
    },
    'watch.list': () => watcher.list(),
    'watch.add': (url: unknown) => watcher.add(str(url), ''),
    'watch.remove': (id: unknown) => watcher.remove(str(id, 100)),
    'watch.interval': (id: unknown, m: unknown) => watcher.setInterval(str(id, 100), num(m)),
    'watch.check': (id: unknown) => watcher.check(str(id, 100)),
    'watch.seen': (id: unknown) => watcher.seen(str(id, 100)),
    'hidden.list': () => elementHider.list(),
    'hidden.remove': (host: unknown, selector: unknown) => elementHider.remove(str(host, 300), typeof selector === 'string' ? selector : undefined),
    'sites.list': () => sitePrefs.list(),
    'safety.allow': (url: unknown) => {
      safety.allow(str(url));
      tabs.navigate(str(url));
    },
    'sites.setCss': (host: unknown, css: unknown) => sitePrefs.setCss(str(host, 300), str(css, 20000)),
    'sites.remove': (host: unknown) => sitePrefs.remove(str(host, 300)),
    'backup.files': () => BACKUP_FILES,
    'backup.export': (files: unknown) => exportBackup(win, Array.isArray(files) ? files.map(f => str(f, 60)) : [], lifecycle.flushAll),
    'backup.import': () => importBackup(win, lifecycle.flushAll),
    'profiles.list': () => ({ list: listProfiles(), current: currentProfile().id }),
    'profiles.create': (name: unknown) => createProfile(str(name, 40)),
    'profiles.rename': (id: unknown, name: unknown) => renameProfile(str(id, 40), str(name, 40)),
    'profiles.open': (id: unknown) => openProfile(str(id, 40)),
    'profiles.remove': async (id: unknown) => {
      const p = listProfiles().find(x => x.id === str(id, 40));
      if (!p) return false;
      const tr = settings.get('general.language') === 'tr';
      const c = await dialog.showMessageBox(win, { type: 'warning', buttons: tr ? ['Sil', 'Vazgeç'] : ['Delete', 'Cancel'], defaultId: 1, cancelId: 1, message: tr ? `"${p.name}" profili silinsin mi?` : `Delete the profile "${p.name}"?`, detail: tr ? 'Bu profilin geçmişi, yer imleri, çerezleri ve ayarları kalıcı olarak silinir.' : "This profile's history, bookmarks, cookies and settings are permanently deleted." });
      return c.response === 0 && deleteProfile(p.id);
    },
    'bookmarks.add': (url: unknown, title: unknown) => bookmarks.add(str(url), str(title, 500)),
    'bookmarks.update': (id: unknown, patch: unknown) => bookmarks.update(str(id, 100), (patch ?? {}) as object),
    'bookmarks.remove': (id: unknown) => bookmarks.remove(str(id, 100)),
    'bookmarks.move': (id: unknown, idx: unknown) => bookmarks.move(str(id, 100), num(idx)),
    'downloads.list': () => downloads.list(),
    'downloads.pause': (id: unknown) => downloads.pause(str(id, 100)),
    'downloads.resume': (id: unknown) => downloads.resume(str(id, 100)),
    'downloads.cancel': (id: unknown) => downloads.cancel(str(id, 100)),
    'downloads.open': (id: unknown) => downloads.open(str(id, 100)),
    'downloads.show': (id: unknown) => downloads.showInFolder(str(id, 100)),
    'downloads.hash': (id: unknown) => downloads.hash(str(id, 100)),
    'downloads.remove': (id: unknown) => downloads.remove(str(id, 100)),
    'downloads.clear': () => downloads.clearFinished(),
    'downloads.chooseDir': async () => {
      const dir = await downloads.chooseDirectory(win);
      if (dir) settings.set('downloads.directory', dir);
      return dir;
    },
    'update.status': () => updater.status,
    'update.check': () => updater.check(),
    'update.download': () => updater.download(),
    'update.install': () => updater.install(),
    'app.info': () => appInfo(),
    'bg.pool': () => ({ builtin: listBuiltin().map(b => b.id), custom: listCustom().map(c => c.id) }),
    'sessions.list': () => sessions.list(),
    'sessions.save': (name: unknown) => sessions.save(str(name, 80), tabs.sessionData()),
    'sessions.restore': (id: unknown, replace: unknown) => {
      const s = sessions.get(str(id, 100));
      if (s) tabs.restoreSession(s.tabs, !!replace);
    },
    'sessions.rename': (id: unknown, name: unknown) => sessions.rename(str(id, 100), str(name, 80)),
    'sessions.remove': (id: unknown) => sessions.remove(str(id, 100)),
    'todos.list': () => todos.list(),
    'todos.add': (text: unknown) => todos.add(str(text, 200)),
    'todos.toggle': (id: unknown) => todos.toggle(str(id, 100)),
    'todos.remove': (id: unknown) => todos.remove(id ? str(id, 100) : ''),
    'closed.list': () => ({ urls: [...new Set(tabs.recentlyClosed())].slice(0, 8).map(url => ({ url, title: history.titleOf(url) })), session: previousSession.tabs.length }),
    'closed.session': () => {
      const list = previousSession.tabs;
      previousSession.tabs = [];
      tabs.restoreSession(list, false);
    },
    'tiles.list': () => tiles.list(),
    'tiles.add': (title: unknown, url: unknown, folder: unknown, icon: unknown, page: unknown) => tiles.add(str(title, 80), resolveInput(str(url)).url, str(folder, 40), str(icon ?? '', 200_000), str(page ?? '', 20)),
    'tiles.update': (id: unknown, title: unknown, url: unknown, folder: unknown, icon: unknown) => tiles.update(str(id, 100), str(title, 80), resolveInput(str(url)).url, str(folder, 40), str(icon ?? '', 200_000)),
    'tiles.folder': (id: unknown, folder: unknown) => tiles.setFolder(str(id, 100), str(folder, 40)),
    'tiles.remove': (id: unknown) => tiles.remove(str(id, 100)),
    'tiles.move': (id: unknown, to: unknown) => tiles.move(str(id, 100), num(to)),
    'themes.list': () => ({ looks: themes.list(), spaces: tabs.spaceNames().filter(Boolean) }),
    'themes.save': (name: unknown) => themes.save(str(name, 40)),
    'themes.apply': (id: unknown) => themes.apply(str(id, 60)),
    'themes.remove': (id: unknown) => themes.remove(str(id, 60)),
    'clip.enabled': () => settings.get<boolean>('tools.clipboardHistory'),
    'clip.list': () => clipHistory.list(),
    'clip.copy': (i: unknown) => clipHistory.copy(num(i)),
    'clip.remove': (i: unknown) => clipHistory.remove(num(i)),
    'clip.clear': () => clipHistory.clear(),
    'badges.list': () => badges.list(),
    'cards.get': () => extras.cardDecks(),
    'cards.save': (list: unknown) => extras.saveDecks(list),
    'cite.list': () => extras.citations(),
    'cite.remove': (id: unknown) => extras.removeCitation(str(id, 40)),
    'sitelock.list': () => extras.lockedSites(),
    'sitelock.add': (site: unknown) => extras.addSite(str(site, 300)),
    'sitelock.remove': (site: unknown, pw: unknown) => extras.removeSite(str(site, 300), str(pw, 1000)),
    'sitelock.unlock': (url: unknown, pw: unknown) => extras.openSite(str(url, 4000), str(pw, 1000)),
    'page.printSelf': () => tabs.activeContents()?.print(),
    'qr.open': (url: unknown) => {
      const u = str(url);
      if (/^https?:\/\//i.test(u)) tabs.create(u, { afterId: tabs.active()?.id });
    },
    'look.pack': (id: unknown) => {
      const pack = PACKS.find(p => p.id === str(id, 20));
      if (!pack) return;
      themes.forget();
      settings.setMany(pack.values);
    },
    'bg.addFolder': async () => {
      const added = await addFolder(win);
      if (added.length) settings.setMany({ 'background.custom': added[0], 'background.source': 'custom', 'background.rotate': 'slide' });
      return added.length;
    },
    'look.reset': () => {
      themes.forget();
      // The user's own pictures, saved themes, extra pages, tiles and lists stay.
      const keep = new Set(['background.custom', 'background.colorsBefore', 'newtab.pages', 'newtab.frequentHidden']);
      const values: Record<string, string | number | boolean> = {};
      for (const [key, def] of SETTINGS_BY_KEY) if (/^(appearance|background|newtab|theme)\./.test(key) && !keep.has(key)) values[key] = def.default as string | number | boolean;
      const pages = parsePages(settings.get('newtab.pages')).map(p => ({ ...p, sizes: {} }));
      values['newtab.pages'] = JSON.stringify(pages);
      settings.setMany(values);
    },
    'tiles.dropPage': (page: unknown) => tiles.dropPage(str(page, 20)),
    'settings.setMany': (values: unknown) => settings.setMany(values && typeof values === 'object' ? (values as Record<string, string>) : {}),
    'bg.data': (kind: unknown, id: unknown) => backgroundData(str(kind, 10), str(id, 200)),
    'toolbar.customize': () => send('ui:customize'),
    'theme.export': () => exportTheme(win),
    'theme.import': () => importTheme(win),
    'nav.open': (url: unknown, newTab: unknown) => {
      const u = resolveInput(str(url), filtersFromSettings(settings.all())).url;
      if (newTab) tabs.create(u, { afterId: tabs.active()?.id });
      else tabs.navigate(u);
    },
  };

  return { ui: uiApi, internal: internalApi, lockedOk: LOCKED_OK };
}

export function registerIpc(): void {
  const apis = new WeakMap<BrowserWindowContext, ReturnType<typeof apiFor>>();
  const api = (ctx: BrowserWindowContext) => apis.get(ctx) ?? apis.set(ctx, apiFor(ctx)).get(ctx)!;

  ipcMain.handle('ui', (e: IpcMainInvokeEvent, method: string, ...args: unknown[]) => {
    const ctx = windows.find(c => c.win.webContents === e.sender);
    if (!ctx) throw new Error('forbidden');
    const { ui: handlers, lockedOk } = api(ctx);
    if (lock.locked && !lockedOk.has(method)) return null;
    const fn = handlers[method];
    if (!fn) throw new Error('unknown method ' + method);
    return fn(...args);
  });

  ipcMain.handle('internal', (e: IpcMainInvokeEvent, method: string, ...args: unknown[]) => {
    const frameUrl = e.senderFrame?.url ?? '';
    // Only top-level internal pages hosted in one of our tabs may use this API.
    const ctx = windows.find(c => c.tabs.allContents().includes(e.sender) || c.panel.contents().includes(e.sender));
    if (!frameUrl.startsWith('zelvo://') || e.senderFrame !== e.sender.mainFrame || !ctx) throw new Error('forbidden');
    if (method === 'keymap.record') {
      if (args[0]) recordingKeys.add(e.sender.id);
      else recordingKeys.delete(e.sender.id);
      return;
    }
    // Pages in the side panel have no tab of their own, so "the current window" is the one holding them.
    if (method === 'page.private') return e.sender.session === session.fromPartition(PRIVATE_PARTITION);
    const fn = api(ctx).internal[method];
    if (!fn) throw new Error('unknown method ' + method);
    return fn(...args);
  });

  // Push events to the UI and to open internal pages.
  const broadcast = (name: string, payload?: unknown) => {
    for (const { win, tabs, panel } of windows) {
      if (!win.isDestroyed()) win.webContents.send('ui:event', name, payload);
      for (const wc of [...tabs.allContents(), ...panel.contents()]) {
        if (!wc.isDestroyed() && wc.getURL().startsWith('zelvo://')) wc.send('internal:event', name, payload);
      }
    }
  };
  settings.on('change', (_k, _v, all) => broadcast('settings', all));
  downloads.on('change', () => broadcast('downloads'));
  bookmarks.on('change', () => broadcast('bookmarks'));
  updater.on('status', s => broadcast('update', s));
  sessions.on('change', () => broadcast('sessions'));
  tiles.on('change', () => broadcast('tiles'));
  todos.on('change', () => broadcast('todos'));
  themes.on('change', () => broadcast('themes'));
  clipHistory.on('change', () => broadcast('clipboard'));
  permissions.onChange = () => broadcast('permissions');
  notes.on('change', (id: string) => broadcast('notes', id));
  watcher.on('change', () => broadcast('watch'));
  boards.on('change', () => broadcast('board'));
  recorder.on('change', () => broadcast('macros'));
  timers.on('change', () => broadcast('timers'));
  offline.on('change', () => broadcast('offline'));
  vault.on('change', () => broadcast('vault'));
  share.on('change', () => broadcast('share'));
}
