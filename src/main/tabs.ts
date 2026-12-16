import path from 'node:path';
import { BrowserWindow, Menu, WebContentsView, clipboard, shell, type WebContents, type ContextMenuParams } from 'electron';
import { history } from './history';
import { settings } from './settings-service';
import { t } from '../shared/i18n';
import type { Lang } from '../shared/settings';
import type { Rect, TabState, TabsSnapshot } from '../shared/types';
import { isInternal, resolveInput } from '../shared/url';

export const NEWTAB_URL = 'zelvo://newtab/';
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

interface Tab {
  id: number;
  view: WebContentsView;
  state: TabState;
}

let nextTabId = 1;

export class TabManager {
  private tabs: Tab[] = [];
  private activeId = -1;
  private bounds: Rect = { x: 0, y: 80, width: 800, height: 600 };
  private htmlFullscreen = false;
  private frozen = false;
  private closedStack: string[] = [];
  onContentsCreated?: (wc: WebContents) => void;

  constructor(private win: BrowserWindow, private preloadPath: string, private onChange: () => void) {}

  get lang(): Lang {
    return settings.get<Lang>('general.language');
  }

  // ---- lifecycle ---------------------------------------------------------

  create(url = NEWTAB_URL, opts: { active?: boolean; afterId?: number } = {}): number {
    const view = new WebContentsView({
      webPreferences: {
        preload: this.preloadPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        safeDialogs: true,
        spellcheck: settings.get<boolean>('advanced.spellcheck'),
        scrollBounce: false,
      },
    });
    view.setBackgroundColor('#00000000');
    const id = nextTabId++;
    const tab: Tab = {
      id,
      view,
      state: {
        id, title: t(this.lang, 'newTab'), url, favicon: '', loading: false, canGoBack: false,
        canGoForward: false, audible: false, muted: false, pinned: false, crashed: false, zoom: 1,
      },
    };

    const afterIdx = this.tabs.findIndex(x => x.id === (opts.afterId ?? -1));
    if (afterIdx >= 0 && settings.get<boolean>('tabs.openNextToCurrent')) {
      // place after the opener and any tabs it opened just before
      this.tabs.splice(afterIdx + 1, 0, tab);
    } else {
      this.tabs.push(tab);
    }
    this.wire(tab);
    this.onContentsCreated?.(view.webContents);
    view.webContents.loadURL(url).catch(() => {});
    if (opts.active !== false || this.activeId < 0) this.activate(id);
    else this.emit();
    return id;
  }

  private wire(tab: Tab): void {
    const wc = tab.view.webContents;
    const s = tab.state;
    const sync = () => {
      if (wc.isDestroyed()) return;
      s.url = wc.getURL() || s.url;
      s.canGoBack = wc.navigationHistory.canGoBack();
      s.canGoForward = wc.navigationHistory.canGoForward();
      s.audible = wc.isCurrentlyAudible();
      s.muted = wc.isAudioMuted();
      this.emit();
    };

    wc.on('did-start-loading', () => {
      s.loading = true;
      s.crashed = false;
      sync();
    });
    wc.on('did-stop-loading', () => {
      s.loading = false;
      sync();
    });
    wc.on('page-title-updated', (_e, title) => {
      s.title = title;
      if (!isInternal(s.url)) history.updateTitle(wc.getURL(), title);
      this.emit();
    });
    wc.on('page-favicon-updated', (_e, icons) => {
      s.favicon = icons[0] ?? '';
      this.emit();
    });
    wc.on('did-navigate', (_e, url) => {
      s.favicon = '';
      if (isInternal(url)) s.title = this.internalTitle(url);
      history.record(url, wc.getTitle());
      this.applyZoom(tab);
      sync();
    });
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame) return;
      history.record(url, wc.getTitle());
      sync();
    });
    wc.on('audio-state-changed', sync);
    wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
      if (!isMainFrame || code === -3 || isInternal(url)) return; // -3 = aborted
      const q = new URLSearchParams({ code: String(code), desc, url });
      wc.loadURL(`zelvo://error/?${q}`).catch(() => {});
    });
    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return;
      s.crashed = true;
      s.loading = false;
      this.emit();
    });
    wc.on('enter-html-full-screen', () => {
      this.htmlFullscreen = true;
      this.layout();
      this.win.webContents.send('ui:fullscreen', true);
    });
    wc.on('leave-html-full-screen', () => {
      this.htmlFullscreen = false;
      this.layout();
      this.win.webContents.send('ui:fullscreen', false);
    });
    wc.on('found-in-page', (_e, result) => {
      this.win.webContents.send('ui:find-result', { active: result.activeMatchOrdinal, total: result.matches });
    });
    wc.on('context-menu', (_e, params) => this.contextMenu(tab, params));
    wc.setWindowOpenHandler(details => {
      const bg = details.disposition === 'background-tab' || settings.get<boolean>('tabs.linksInBackground');
      if (/^https?:|^zelvo:/.test(details.url)) {
        this.create(details.url, { active: details.disposition === 'background-tab' ? false : !bg || details.disposition === 'new-window', afterId: tab.id });
      }
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      // Sites may not navigate a tab into internal pages.
      if (isInternal(url) && !isInternal(wc.getURL())) e.preventDefault();
    });
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'mouseDown') return;
      // mouse back/forward buttons are delivered as app-command on Windows (handled in window.ts)
    });
  }

  private internalTitle(url: string): string {
    const host = new URL(url).hostname;
    const map: Record<string, Parameters<typeof t>[1]> = {
      newtab: 'newTab', settings: 'settings', history: 'history', bookmarks: 'bookmarks', downloads: 'downloads',
    };
    return map[host] ? t(this.lang, map[host]) : 'Zelvo';
  }

  close(id: number): void {
    const idx = this.tabs.findIndex(x => x.id === id);
    if (idx < 0) return;
    const [tab] = this.tabs.splice(idx, 1);
    const url = tab.view.webContents.getURL();
    if (url && url !== NEWTAB_URL) {
      this.closedStack.push(url);
      if (this.closedStack.length > 25) this.closedStack.shift();
    }
    this.win.contentView.removeChildView(tab.view);
    tab.view.webContents.close();
    if (!this.tabs.length) {
      this.create(NEWTAB_URL);
      return;
    }
    if (this.activeId === id) {
      const next = this.tabs[Math.min(idx, this.tabs.length - 1)];
      this.activate(next.id);
    } else this.emit();
  }

  closeOthers(id: number): void {
    for (const tab of [...this.tabs]) if (tab.id !== id && !tab.state.pinned) this.close(tab.id);
  }

  closeToRight(id: number): void {
    const idx = this.tabs.findIndex(x => x.id === id);
    for (const tab of this.tabs.slice(idx + 1)) if (!tab.state.pinned) this.close(tab.id);
  }

  reopenClosed(): void {
    const url = this.closedStack.pop();
    if (url) this.create(url);
  }

  duplicate(id: number): void {
    const tab = this.get(id);
    if (tab) this.create(tab.view.webContents.getURL(), { afterId: id });
  }

  activate(id: number): void {
    const tab = this.get(id);
    if (!tab) return;
    const prev = this.get(this.activeId);
    if (prev && prev !== tab) this.win.contentView.removeChildView(prev.view);
    this.activeId = id;
    if (!this.frozen) this.win.contentView.addChildView(tab.view);
    this.layout();
    if (!this.frozen) tab.view.webContents.focus();
    this.emit();
  }

  activateRelative(delta: number): void {
    const idx = this.tabs.findIndex(x => x.id === this.activeId);
    if (idx < 0) return;
    const next = this.tabs[(idx + delta + this.tabs.length) % this.tabs.length];
    this.activate(next.id);
  }

  activateIndex(i: number): void {
    const tab = i === 8 ? this.tabs[this.tabs.length - 1] : this.tabs[i];
    if (tab) this.activate(tab.id);
  }

  move(id: number, toIndex: number): void {
    const idx = this.tabs.findIndex(x => x.id === id);
    if (idx < 0) return;
    const [tab] = this.tabs.splice(idx, 1);
    this.tabs.splice(Math.max(0, Math.min(this.tabs.length, toIndex)), 0, tab);
    this.emit();
  }

  togglePin(id: number): void {
    const tab = this.get(id);
    if (!tab) return;
    tab.state.pinned = !tab.state.pinned;
    // pinned tabs stay at the start
    this.tabs.sort((a, b) => Number(b.state.pinned) - Number(a.state.pinned));
    this.emit();
  }

  toggleMute(id: number): void {
    const tab = this.get(id);
    if (!tab) return;
    const wc = tab.view.webContents;
    wc.setAudioMuted(!wc.isAudioMuted());
    tab.state.muted = wc.isAudioMuted();
    this.emit();
  }

  // ---- navigation ---------------------------------------------------------

  get(id: number): Tab | undefined {
    return this.tabs.find(x => x.id === id);
  }

  active(): Tab | undefined {
    return this.get(this.activeId);
  }

  activeContents(): WebContents | undefined {
    return this.active()?.view.webContents;
  }

  navigate(input: string, id = this.activeId): void {
    const tab = this.get(id);
    if (!tab) return;
    const { url } = resolveInput(input);
    tab.view.webContents.loadURL(url).catch(() => {});
    tab.view.webContents.focus();
  }

  openInActiveOrNew(url: string): void {
    const tab = this.active();
    if (tab && (tab.view.webContents.getURL() === NEWTAB_URL || !tab.view.webContents.getURL())) this.navigate(url);
    else this.create(url, { afterId: this.activeId });
  }

  /** Opens an internal page, reusing an existing tab that shows it. */
  openInternal(page: string): void {
    const target = `zelvo://${page}/`;
    const existing = this.tabs.find(x => x.view.webContents.getURL().startsWith(target));
    if (existing) this.activate(existing.id);
    else this.openInActiveOrNew(target);
  }

  back(id = this.activeId): void {
    const wc = this.get(id)?.view.webContents;
    if (wc?.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  }

  forward(id = this.activeId): void {
    const wc = this.get(id)?.view.webContents;
    if (wc?.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  }

  reload(id = this.activeId, hard = false): void {
    const wc = this.get(id)?.view.webContents;
    if (!wc) return;
    if (hard) wc.reloadIgnoringCache();
    else wc.reload();
  }

  stop(id = this.activeId): void {
    this.get(id)?.view.webContents.stop();
  }

  // ---- zoom & find ----------------------------------------------------------

  private applyZoom(tab: Tab): void {
    tab.view.webContents.setZoomFactor(tab.state.zoom);
  }

  zoom(dir: 1 | -1 | 0): void {
    const tab = this.active();
    if (!tab) return;
    if (dir === 0) tab.state.zoom = 1;
    else {
      const cur = tab.state.zoom;
      const i = ZOOM_STEPS.findIndex(z => z >= cur - 0.001);
      const next = dir > 0 ? ZOOM_STEPS.find(z => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find(z => z < cur - 0.001);
      tab.state.zoom = next ?? ZOOM_STEPS[i] ?? 1;
    }
    this.applyZoom(tab);
    this.emit();
  }

  find(text: string, forward = true, findNext = false): void {
    const wc = this.activeContents();
    if (!wc) return;
    if (!text) {
      wc.stopFindInPage('clearSelection');
      return;
    }
    wc.findInPage(text, { forward, findNext });
  }

  stopFind(): void {
    this.activeContents()?.stopFindInPage('clearSelection');
  }

  // ---- layout ---------------------------------------------------------------

  setBounds(r: Rect): void {
    this.bounds = {
      x: Math.round(r.x), y: Math.round(r.y), width: Math.max(0, Math.round(r.width)), height: Math.max(0, Math.round(r.height)),
    };
    this.layout();
  }

  layout(): void {
    const tab = this.active();
    if (!tab) return;
    if (this.htmlFullscreen) {
      const [w, h] = this.win.getContentSize();
      tab.view.setBounds({ x: 0, y: 0, width: w, height: h });
    } else tab.view.setBounds(this.bounds);
  }

  /**
   * Temporarily hides the page so that UI popups (menus, suggestions) can be drawn above it.
   * Returns a snapshot of the page so the UI can show it underneath the popup.
   */
  async freeze(): Promise<string> {
    const tab = this.active();
    if (!tab || this.frozen) return '';
    let shot = '';
    try {
      const img = await tab.view.webContents.capturePage();
      shot = img.isEmpty() ? '' : img.toDataURL();
    } catch {
      /* ignore */
    }
    this.frozen = true;
    this.win.contentView.removeChildView(tab.view);
    return shot;
  }

  unfreeze(): void {
    if (!this.frozen) return;
    this.frozen = false;
    const tab = this.active();
    if (tab) {
      this.win.contentView.addChildView(tab.view);
      this.layout();
    }
  }

  // ---- state ----------------------------------------------------------------

  snapshot(): TabsSnapshot {
    return { tabs: this.tabs.map(x => ({ ...x.state })), activeId: this.activeId };
  }

  urls(): string[] {
    return this.tabs.map(x => x.view.webContents.getURL()).filter(u => u && !u.startsWith('zelvo://error'));
  }

  count(): number {
    return this.tabs.length;
  }

  allContents(): WebContents[] {
    return this.tabs.map(x => x.view.webContents);
  }

  private emitTimer: NodeJS.Timeout | null = null;
  private emit(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.onChange();
    }, 16);
  }

  destroy(): void {
    for (const tab of this.tabs) if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
    this.tabs = [];
  }

  // ---- context menu ---------------------------------------------------------

  private contextMenu(tab: Tab, p: ContextMenuParams): void {
    const L = this.lang;
    const wc = tab.view.webContents;
    const tr = L === 'tr';
    const items: Electron.MenuItemConstructorOptions[] = [];
    if (p.linkURL) {
      items.push(
        { label: tr ? 'Bağlantıyı yeni sekmede aç' : 'Open link in new tab', click: () => this.create(p.linkURL, { active: false, afterId: tab.id }) },
        { label: tr ? 'Bağlantı adresini kopyala' : 'Copy link address', click: () => clipboard.writeText(p.linkURL) },
        { type: 'separator' },
      );
    }
    if (p.mediaType === 'image' && p.srcURL) {
      items.push(
        { label: tr ? 'Görseli yeni sekmede aç' : 'Open image in new tab', click: () => this.create(p.srcURL, { active: false, afterId: tab.id }) },
        { label: tr ? 'Görseli farklı kaydet…' : 'Save image as…', click: () => wc.downloadURL(p.srcURL) },
        { label: tr ? 'Görseli kopyala' : 'Copy image', click: () => wc.copyImageAt(p.x, p.y) },
        { label: tr ? 'Görsel adresini kopyala' : 'Copy image address', click: () => clipboard.writeText(p.srcURL) },
        { type: 'separator' },
      );
    }
    if (p.selectionText) {
      const q = p.selectionText.trim().slice(0, 200);
      items.push(
        { label: tr ? 'Kopyala' : 'Copy', role: 'copy' },
        { label: (tr ? 'Google\'da ara: "' : 'Search Google for "') + (q.length > 30 ? q.slice(0, 30) + '…' : q) + '"', click: () => this.create(resolveInput(q).kind === 'url' ? resolveInput(q).url : 'https://www.google.com/search?q=' + encodeURIComponent(q), { afterId: tab.id }) },
        { type: 'separator' },
      );
    }
    if (p.isEditable) {
      items.push(
        { label: tr ? 'Geri al' : 'Undo', role: 'undo' },
        { label: tr ? 'Kes' : 'Cut', role: 'cut' },
        { label: tr ? 'Kopyala' : 'Copy', role: 'copy' },
        { label: tr ? 'Yapıştır' : 'Paste', role: 'paste' },
        { label: tr ? 'Tümünü seç' : 'Select all', role: 'selectAll' },
        { type: 'separator' },
      );
      for (const sug of p.dictionarySuggestions.slice(0, 5)) items.unshift({ label: sug, click: () => wc.replaceMisspelling(sug) });
    }
    if (!p.linkURL && !p.selectionText && !p.isEditable && p.mediaType !== 'image') {
      items.push(
        { label: tr ? 'Geri' : 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
        { label: tr ? 'İleri' : 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
        { label: tr ? 'Yenile' : 'Reload', click: () => wc.reload() },
        { type: 'separator' },
        { label: tr ? 'Farklı kaydet…' : 'Save as…', click: () => wc.downloadURL(wc.getURL()) },
        { label: tr ? 'Yazdır…' : 'Print…', click: () => wc.print() },
        { label: tr ? 'Sayfa kaynağını görüntüle' : 'View page source', click: () => this.create('view-source:' + wc.getURL(), { afterId: tab.id }) },
        { type: 'separator' },
      );
    }
    if (settings.get<boolean>('advanced.devtools')) {
      items.push({ label: tr ? 'İncele' : 'Inspect', click: () => wc.inspectElement(p.x, p.y) });
    }
    if (p.linkURL && /^https?:/.test(p.linkURL)) {
      items.push({ label: tr ? 'Bağlantıyı sistem tarayıcısında aç' : 'Open link in system browser', click: () => shell.openExternal(p.linkURL) });
    }
    Menu.buildFromTemplate(items).popup({ window: this.win });
  }
}

export const PRELOAD_INTERNAL = (appPath: string) => path.join(appPath, 'dist', 'preload', 'internal.js');
