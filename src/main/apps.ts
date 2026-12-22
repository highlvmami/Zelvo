import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { app, BrowserWindow, clipboard, dialog, Menu, nativeTheme, screen, shell, type Session, type WebContents } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { partitionOf } from './spaces';
import { launcher } from './taskbar';
import { lock } from './lock';
import { composeUrl } from '../shared/mailto';
import { siteOf } from '../shared/thirdparty';

// A1: a site in a window of its own, with its own shortcut and taskbar button.
export interface SiteApp { id: string; name: string; url: string; space: string; links: string[]; bounds?: { x: number; y: number; width: number; height: number } }

const tr = () => settings.get('general.language') !== 'en';
const hidden = () => !app.isPackaged && process.env.ZELVO_HIDDEN === '1';
const site = (url: string): string => {
  try {
    return siteOf(new URL(url).hostname);
  } catch {
    return '';
  }
};

/** An .ico file that holds one PNG. */
function toIco(png: Buffer): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  // Width and height 0 mean 256.
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

async function download(ses: Session, url: string): Promise<{ type: string; data: Buffer } | null> {
  try {
    if (!/^(https?|data):/.test(url)) return null;
    const r = await ses.fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = Buffer.from(await r.arrayBuffer());
    return r.ok && data.length && data.length < 2_000_000 ? { type: (r.headers.get('content-type') ?? '').split(';')[0], data } : null;
  } catch {
    return null;
  }
}

class Apps {
  private store!: JsonStore<{ apps: SiteApp[] }>;
  private open = new Map<BrowserWindow, string>();
  /** Set by main: opens addresses in a normal window. */
  toBrowser: (urls: string[]) => void = () => {};
  onLastClosed: () => void = () => {};

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'apps.json'), () => ({ apps: [] }));
  }

  flush(): void {
    this.store.flush();
  }

  list(): SiteApp[] {
    return this.store.get().apps;
  }

  openCount(): number {
    return this.open.size;
  }

  idFromArgv(argv: string[]): string {
    const id = argv.map(a => /^--zelvo-app=([a-f0-9]{8})$/.exec(a)?.[1]).find(Boolean) ?? '';
    return this.list().some(a => a.id === id) ? id : '';
  }

  private icon(id: string): string {
    return path.join(app.getPath('userData'), 'apps', id + '.ico');
  }

  private save(apps: SiteApp[]): void {
    this.store.set({ apps });
    this.store.flush();
  }

  /** Name, start address and icons, from the site's manifest where it has one. */
  private async describe(wc: WebContents): Promise<{ name: string; url: string; icons: string[] }> {
    const page = await wc.executeJavaScriptInIsolatedWorld(1021, [{ code: `(() => {
      const size = l => parseInt((l.getAttribute('sizes') || '').split('x')[0]) || (/svg/.test(l.type + l.href) ? 512 : l.rel.includes('apple') ? 180 : 16);
      return { manifest: document.querySelector('link[rel=manifest]')?.href || '',
        name: document.querySelector('meta[property="og:site_name"]')?.content || document.querySelector('meta[name=application-name]')?.content || document.title,
        icons: [...document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon]')].sort((a, b) => size(b) - size(a)).slice(0, 4).map(l => l.href) };
    })()` }]).catch(() => null) as { manifest: string; name: string; icons: string[] } | null;
    const at = wc.getURL();
    let name = String(page?.name ?? '');
    let url = at;
    const icons = [...(page?.icons ?? [])].map(String);
    const file = page?.manifest ? await download(wc.session, page.manifest) : null;
    if (file) {
      try {
        const m = JSON.parse(file.data.toString('utf8').replace(/^\ufeff/, '')) as { name?: string; short_name?: string; start_url?: string; icons?: { src?: string; sizes?: string; purpose?: string }[] };
        name = String(m.short_name || m.name || name);
        const start = new URL(String(m.start_url ?? at), page!.manifest);
        if (start.origin === new URL(at).origin) url = start.href;
        const usable = (Array.isArray(m.icons) ? m.icons : []).filter(i => i?.src && (!i.purpose || i.purpose.includes('any')));
        usable.sort((a, b) => parseInt(b.sizes ?? '0') - parseInt(a.sizes ?? '0'));
        icons.unshift(...usable.slice(0, 2).map(i => new URL(String(i.src), page!.manifest).href));
      } catch {
        /* not a usable manifest */
      }
    }
    icons.push(new URL('/favicon.ico', at).href);
    return { name: name.replace(/\s+/g, ' ').trim().slice(0, 40) || new URL(at).hostname, url, icons };
  }

  /** Redraws the first icon that loads as a 256 pixel PNG, in Zelvo's own window. */
  private async makeIcon(ui: WebContents, ses: Session, icons: string[]): Promise<Buffer> {
    for (const url of [...new Set(icons)]) {
      const f = await download(ses, url);
      if (!f) continue;
      const type = /^image\/[\w.+-]+$/.test(f.type) ? f.type : /\.svg($|\?)/.test(url) ? 'image/svg+xml' : 'image/png';
      const png = await ui.executeJavaScript(`new Promise(r => {
        const i = new Image();
        i.onerror = () => r('');
        i.onload = () => {
          const c = document.createElement('canvas');
          c.width = c.height = 256;
          const w = i.naturalWidth || 256, h = i.naturalHeight || 256, k = 256 / Math.max(w, h);
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(i, (256 - w * k) / 2, (256 - h * k) / 2, w * k, h * k);
          r(c.toDataURL('image/png'));
        };
        i.src = ${JSON.stringify(`data:${type};base64,${f.data.toString('base64')}`)};
      })`).catch(() => '') as string;
      if (png.startsWith('data:image/png;base64,')) return Buffer.from(png.slice(22), 'base64');
    }
    return fs.promises.readFile(path.join(app.getAppPath(), 'assets', 'logo', 'zelvo-256.png'));
  }

  /** Asks, then makes the shortcuts. Returns the name, or '' when nothing was made. */
  async install(win: BrowserWindow, wc: WebContents, space: string): Promise<string> {
    if (!/^https?:/.test(wc.getURL())) return '';
    const d = await this.describe(wc);
    let menu = true;
    if (!hidden()) {
      const r = await dialog.showMessageBox(win, {
        type: 'question', buttons: tr() ? ['Vazgeç', 'Kur'] : ['Cancel', 'Install'], defaultId: 1, cancelId: 0, noLink: true,
        message: tr() ? `"${d.name}" uygulama olarak kurulsun mu?` : `Install "${d.name}" as an app?`,
        detail: tr() ? `Masaüstüne simge eklenir; ${new URL(d.url).hostname} sekmesiz, kendi penceresinde açılır. Giriş yaptığın hesap aynı kalır.` : `Adds an icon to the desktop; ${new URL(d.url).hostname} opens in its own window without tabs. You stay signed in.`,
        checkboxLabel: tr() ? 'Başlat menüsüne de ekle' : 'Add it to the Start menu too', checkboxChecked: true,
      });
      if (r.response !== 1) return '';
      menu = r.checkboxChecked;
    }
    const id = crypto.randomBytes(4).toString('hex');
    await fs.promises.mkdir(path.dirname(this.icon(id)), { recursive: true });
    await fs.promises.writeFile(this.icon(id), toIco(await this.makeIcon(win.webContents, wc.session, d.icons)));
    const folders = hidden() ? [path.dirname(this.icon(id))] : [app.getPath('desktop'), ...(menu ? [path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')] : [])];
    const { file, args } = launcher();
    const base = d.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'Zelvo';
    const links: string[] = [];
    for (const dir of folders) {
      // Never over a shortcut that is already there.
      let link = path.join(dir, base + '.lnk');
      for (let n = 2; fs.existsSync(link); n++) link = path.join(dir, `${base} (${n}).lnk`);
      if (shell.writeShortcutLink(link, 'create', { target: file, args: [...args, '--zelvo-app=' + id].join(' '), description: d.name, icon: this.icon(id), iconIndex: 0, appUserModelId: this.appId(id) })) links.push(link);
    }
    if (!links.length) return '';
    this.save([...this.list(), { id, name: d.name, url: d.url, space, links }]);
    return d.name;
  }

  private appId(id: string): string {
    return 'io.github.highlvmami.zelvo.app.' + id;
  }

  /** Takes the app off the list, and its shortcuts to the recycle bin. */
  async remove(id: string): Promise<void> {
    const a = this.list().find(x => x.id === id);
    if (!a) return;
    for (const [w, i] of [...this.open]) if (i === id) w.close();
    for (const link of a.links) {
      try {
        // Only while it is still ours: the user may have put another file in its place.
        if (shell.readShortcutLink(link).args?.includes('--zelvo-app=' + id)) await shell.trashItem(link);
      } catch {
        /* moved or deleted by the user */
      }
    }
    await fs.promises.rm(this.icon(id), { force: true });
    this.save(this.list().filter(x => x.id !== id));
  }

  launch(id: string, url?: string): void {
    const a = this.list().find(x => x.id === id);
    if (!a) return;
    const running = [...this.open].find(([, i]) => i === id)?.[0];
    if (running && !url) {
      if (lock.locked) return;
      if (running.isMinimized()) running.restore();
      return running.focus();
    }
    const theme = settings.get<string>('appearance.theme');
    if (theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme;
    const partition = partitionOf(a.space);
    const b = a.bounds;
    const seen = b && !running && screen.getAllDisplays().some(({ workArea: d }) => b.x >= d.x - 50 && b.y >= d.y - 50 && b.x < d.x + d.width && b.y < d.y + d.height);
    const win = new BrowserWindow({
      width: b?.width ?? 1100, height: b?.height ?? 760, ...(seen ? { x: b.x, y: b.y } : {}),
      show: false, autoHideMenuBar: true, title: a.name, icon: this.icon(id), backgroundColor: nativeTheme.shouldUseDarkColors ? '#111318' : '#ffffff',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, safeDialogs: true, ...(partition ? { partition } : {}) },
    });
    win.setMenu(null);
    const { file, args } = launcher();
    win.setAppDetails({ appId: this.appId(id), appIconPath: this.icon(id), appIconIndex: 0, relaunchCommand: [`"${file}"`, ...args, '--zelvo-app=' + id].join(' '), relaunchDisplayName: a.name });
    this.open.set(win, id);
    let shown = false;
    const show = () => {
      if (!hidden() && !lock.locked && shown) win.show();
    };
    win.once('ready-to-show', () => {
      shown = true;
      show();
    });
    // The start password covers these windows too; it is typed in a normal one.
    const off = lock.attach({
      setLocked: on => {
        if (win.isDestroyed()) return;
        win.webContents.setAudioMuted(on);
        if (!on) return show();
        win.hide();
        this.toBrowser([]);
      },
      send: () => {},
    });
    win.on('close', () => {
      if (win.isFullScreen() || win.isMinimized()) return;
      const bounds = win.getNormalBounds();
      this.store.set({ apps: this.list().map(x => (x.id === id ? { ...x, bounds } : x)) });
    });
    win.on('closed', () => {
      off();
      this.open.delete(win);
      if (!this.open.size) this.onLastClosed();
    });
    this.wire(win, a);
    win.loadURL(url ?? a.url).catch(() => {});
  }

  private wire(win: BrowserWindow, a: SiteApp): void {
    const wc = win.webContents;
    const elsewhere = (url: string) => {
      if (/^mailto:/i.test(url)) {
        const service = settings.get<string>('general.mailto');
        if (service === 'system') void shell.openExternal(url.slice(0, 2000)).catch(() => {});
        else this.toBrowser([composeUrl(url, service)]);
      } else if (/^https?:/.test(url)) {
        if (site(url) === site(a.url)) this.launch(a.id, url);
        else this.toBrowser([url]);
      }
    };
    wc.setWindowOpenHandler(d => {
      elsewhere(d.url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      if (/^https?:/.test(url)) return;
      e.preventDefault();
      if (/^mailto:/i.test(url)) elsewhere(url);
    });
    // Signing in can lead to another site; its address is then shown, as there is no address bar.
    const title = () => {
      const url = wc.getURL();
      const own = site(url) === site(a.url);
      const t = wc.getTitle();
      win.setTitle(own ? t || a.name : `${/^https?:/.test(url) ? new URL(url).host : 'Zelvo'} — ${t}`);
    };
    wc.on('page-title-updated', e => {
      e.preventDefault();
      title();
    });
    wc.on('did-navigate', title);
    wc.on('will-prevent-unload', e => {
      const r = hidden() ? 0 : dialog.showMessageBoxSync(win, { type: 'question', buttons: tr() ? ['Çık', 'Kal'] : ['Leave', 'Stay'], defaultId: 1, cancelId: 1, noLink: true, message: tr() ? 'Yaptığın değişiklikler kaydedilmemiş olabilir. Çıkılsın mı?' : 'Changes you made may not be saved. Leave?' });
      if (r === 0) e.preventDefault();
    });
    const nav = wc.navigationHistory;
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown') return;
      const run = i.key === 'F5' || (i.control && i.key.toLowerCase() === 'r') ? () => wc.reload()
        : i.alt && i.key === 'ArrowLeft' ? () => nav.goBack()
          : i.alt && i.key === 'ArrowRight' ? () => nav.goForward()
            : i.key === 'F11' ? () => win.setFullScreen(!win.isFullScreen())
              : i.control && (i.key === '+' || i.key === '=') ? () => wc.setZoomLevel(Math.min(4, wc.getZoomLevel() + 0.5))
                : i.control && i.key === '-' ? () => wc.setZoomLevel(Math.max(-4, wc.getZoomLevel() - 0.5))
                  : i.control && i.key === '0' ? () => wc.setZoomLevel(0)
                    : i.control && i.key.toLowerCase() === 'w' ? () => win.close() : null;
      if (!run) return;
      e.preventDefault();
      run();
    });
    win.on('app-command', (_e, cmd) => {
      if (cmd === 'browser-backward') nav.goBack();
      if (cmd === 'browser-forward') nav.goForward();
    });
    wc.on('context-menu', (_e, p) => {
      const t = tr();
      Menu.buildFromTemplate([
        ...(p.isEditable ? [{ role: 'cut' as const, label: t ? 'Kes' : 'Cut' }, { role: 'paste' as const, label: t ? 'Yapıştır' : 'Paste' }] : []),
        ...(p.selectionText || p.isEditable ? [{ role: 'copy' as const, label: t ? 'Kopyala' : 'Copy' }, { type: 'separator' as const }] : []),
        ...(/^https?:/.test(p.linkURL) ? [{ label: t ? 'Bağlantıyı kopyala' : 'Copy link', click: () => void clipboard.writeText(p.linkURL) }, { label: t ? "Bağlantıyı Zelvo'da aç" : 'Open link in Zelvo', click: () => this.toBrowser([p.linkURL]) }, { type: 'separator' as const }] : []),
        { label: t ? 'Geri' : 'Back', enabled: nav.canGoBack(), click: () => nav.goBack() },
        { label: t ? 'İleri' : 'Forward', enabled: nav.canGoForward(), click: () => nav.goForward() },
        { label: t ? 'Yenile' : 'Reload', click: () => wc.reload() },
        { label: t ? "Bu sayfayı Zelvo'da aç" : 'Open this page in Zelvo', enabled: /^https?:/.test(wc.getURL()), click: () => this.toBrowser([wc.getURL()]) },
      ]).popup({ window: win });
    });
  }
}

export const apps = new Apps();
