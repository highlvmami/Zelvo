import { WebContentsView, type BrowserWindow, type WebContents } from 'electron';
import { permissions } from './permissions';
import { settings } from './settings-service';
import type { Rect } from '../shared/types';

export interface PanelApp {
  id: string;
  title: string;
  url: string;
  icon: string;
}

/** Built-in and user-added side panel apps (E1). */
export function panelApps(): PanelApp[] {
  const tr = settings.get('general.language') !== 'en';
  const apps: PanelApp[] = [{ id: 'notes', title: tr ? 'Notlar' : 'Notes', url: 'zelvo://notes/', icon: 'note' }];
  if (settings.get<boolean>('panel.whatsapp')) apps.push({ id: 'whatsapp', title: 'WhatsApp', url: 'https://web.whatsapp.com/', icon: 'whatsapp' });
  if (settings.get<boolean>('panel.spotify')) apps.push({ id: 'spotify', title: 'Spotify', url: 'https://open.spotify.com/', icon: 'music' });
  for (const raw of String(settings.get('panel.custom') ?? '').split(/[,\s]+/)) {
    if (!raw) continue;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
      apps.push({ id: 'c:' + u.href, title: u.hostname.replace(/^www\./, ''), url: u.href, icon: 'globe' });
    } catch {
      /* ignore bad entries */
    }
  }
  return apps;
}

/**
 * Keeps one view per panel app alive (so WhatsApp stays signed in while the panel is closed)
 * and hands the visible one to the tab manager's layout.
 */
export class PanelManager {
  private views = new Map<string, WebContentsView>();
  private usedAt = new Map<string, number>();
  private timer = setInterval(() => this.sleepIdle(), 60_000).unref();
  current = '';
  bounds: Rect | null = null;

  constructor(
    private win: BrowserWindow,
    private preload: string,
    private hooks: { relayout: () => void; openTab: (url: string) => void; wire: (wc: WebContents) => void },
  ) {}

  private make(app: PanelApp): WebContentsView {
    const view = new WebContentsView({
      webPreferences: { preload: this.preload, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, safeDialogs: true },
    });
    const wc = view.webContents;
    this.hooks.wire(wc);
    wc.setWindowOpenHandler(d => {
      if (/^https?:/.test(d.url)) this.hooks.openTab(d.url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      if (url.startsWith('zelvo://') && !wc.getURL().startsWith('zelvo://')) e.preventDefault();
    });
    wc.loadURL(app.url).catch(() => {});
    this.views.set(app.id, view);
    return view;
  }

  /** The view to lay out, if the panel is open. */
  visible(): { view: WebContentsView; bounds: Rect } | null {
    if (!this.current || !this.bounds || this.bounds.width < 50) return null;
    const app = panelApps().find(a => a.id === this.current);
    if (!app) return null;
    const view = this.views.get(app.id) ?? this.make(app);
    return { view, bounds: this.bounds };
  }

  /** Wide sites (Spotify, WhatsApp) break in a narrow panel; shrink them instead of clipping. */
  private fit(view: WebContentsView, app: PanelApp, bounds: Rect): void {
    const wc = view.webContents;
    if (wc.isDestroyed() || app.url.startsWith('zelvo://')) return;
    const pref = String(settings.get('panel.scale') ?? 'auto');
    // Spotify will not go narrower than 800 pixels; anything below that cuts its right side off.
    const scale = pref === 'auto' ? Math.min(1, Math.max(0.34, bounds.width / 820)) : (Number(pref) / 100 || 1);
    // Device emulation is per page, so the same site in an ordinary tab keeps its own size.
    if (scale >= 0.99) return wc.disableDeviceEmulation();
    const w = Math.round(bounds.width / scale);
    const h = Math.round(bounds.height / scale);
    wc.enableDeviceEmulation({ screenPosition: 'desktop', screenSize: { width: w, height: h }, viewPosition: { x: 0, y: 0 }, viewSize: { width: w, height: h }, deviceScaleFactor: 0, scale });
  }

  show(id: string, bounds: Rect | null): void {
    if (this.current && this.current !== id) this.usedAt.set(this.current, Date.now());
    this.current = id;
    this.bounds = bounds;
    const app = panelApps().find(a => a.id === id);
    if (app && bounds && bounds.width >= 50) {
      const view = this.views.get(id) ?? this.make(app);
      this.fit(view, app, bounds);
    }
    this.hooks.relayout();
  }

  hide(): void {
    if (this.current) this.usedAt.set(this.current, Date.now());
    this.current = '';
    this.hooks.relayout();
  }

  reload(id = this.current): void {
    this.views.get(id)?.webContents.reload();
  }

  /**
   * Sites not looked at for as long as it takes a tab to fall asleep are closed and load again when opened.
   * Those that play sound or may send notifications (WhatsApp) stay.
   */
  sleepIdle(now = Date.now()): void {
    if (!settings.get<boolean>('tabs.sleepEnabled')) return;
    const limit = now - settings.get<number>('tabs.sleepMinutes') * 60_000;
    for (const [id, view] of this.views) {
      const wc = view.webContents;
      if (id === this.current || (this.usedAt.get(id) ?? now) > limit || wc.isDestroyed() || wc.isCurrentlyAudible()) continue;
      const url = wc.getURL();
      if (!/^https?:/.test(url) || permissions.get(new URL(url).origin, 'notifications')) continue;
      wc.close();
      this.views.delete(id);
    }
  }

  /** Drops views of apps that were removed in settings. */
  prune(): void {
    const ids = new Set(panelApps().map(a => a.id));
    for (const [id, view] of this.views) {
      if (ids.has(id)) continue;
      if (!view.webContents.isDestroyed()) view.webContents.close();
      this.views.delete(id);
      if (this.current === id) this.current = '';
    }
    this.hooks.relayout();
  }

  contents(): WebContents[] {
    return [...this.views.values()].map(v => v.webContents).filter(wc => !wc.isDestroyed());
  }

  destroy(): void {
    clearInterval(this.timer);
    for (const v of this.views.values()) if (!v.webContents.isDestroyed()) v.webContents.close();
    this.views.clear();
  }

  get window(): BrowserWindow {
    return this.win;
  }
}
