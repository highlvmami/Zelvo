import { isIsolated, partitionOf } from './spaces';
import { composeUrl } from '../shared/mailto';
import os from 'node:os';
import { viewJson } from './jsonview';
import { themes } from './themes';
import { notes } from './notes';
import { readingList } from './readinglist';
import { imageViewer } from './pagetweaks';
import { textLink } from '../shared/textlink';
import { watchBluetooth } from './prompts';
import { installPeek } from './peek';
import path from 'node:path';
import crypto from 'node:crypto';
import { app, BrowserWindow, Menu, WebContentsView, clipboard, shell, type WebContents, type ContextMenuParams, type NavigationEntry, dialog } from 'electron';
import { history } from './history';
import { fulltext } from './fulltext';
import { stats } from './stats';
import { sitePrefs, FONTS, SIZES } from './siteprefs';
import { elementHider } from './elementhider';
import { boards } from './board';
import { extensions } from './extensions';
import { stickies } from './stickies';
import { highlights } from './highlights';
import { applyMedia, togglePip } from './pagetools';
import { session } from 'electron';
import { settings } from './settings-service';
import { t } from '../shared/i18n';
import type { Lang } from '../shared/settings';
import type { Rect, TabGroup, TabState, TabsSnapshot } from '../shared/types';
import { isInternal, resolveInput } from '../shared/url';
import { siteAt } from './resultmarks';
import { filtersFromSettings, isResults, splitList } from '../shared/search';

export const NEWTAB_URL = 'zelvo://newtab/';
export const PRIVATE_PARTITION = 'zelvo-private';
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
export const GROUP_COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange', 'grey'];
const SPLIT_GAP = 6;

/** Zelvo's own pages only sleep when nothing typed or running in them could be lost. */
const canSleep = (url: string): boolean => !url.startsWith('zelvo://') || /^zelvo:\/\/(newtab|history|bookmarks|downloads|settings|whatsnew|shortcuts|badges|stats|offline|reading)\//.test(url);

interface Tab {
  id: number;
  view: WebContentsView;
  state: TabState;
  lastActive: number;
  sleepData?: { entries: NavigationEntry[]; index: number };
  /** G2: blocked hosts on the current page, with counts. */
  blockedHosts?: Map<string, number>;
  /** H2: set while the page is asked whether it may close. */
  unloading?: boolean;
  keep?: () => void;
  /** M1: the current page has played sound or video. */
  media?: boolean;
  /** S1: workspace name. */
  space?: string;
  /** B1: the session the page was made with; undefined is the shared one. */
  part?: string;
}

let nextTabId = 1;

export class TabManager {
  private static all = new Set<TabManager>();
  private unwire = new Map<number, () => void>();
  private timers: NodeJS.Timeout[] = [];
  private tabs: Tab[] = [];
  private groups: TabGroup[] = [];
  private split: { a: number; b: number; ratio: number; more: number[] } | null = null;
  private activeId = -1;
  private bounds: Rect = { x: 0, y: 80, width: 800, height: 600 };
  private htmlFullscreen = false;
  private frozen = false;
  private locked = false;
  private attached = new Set<WebContentsView>();
  private closedStack: string[] = [];
  private thumbs = new Map<number, string>();
  private space = '';
  onContentsCreated?: (wc: WebContents) => void;
  onPageReady?: (wc: WebContents) => void;
  onPeek?: (url: string, priv: boolean, part?: string) => void;
  onAction?: (action: string) => void;
  onLimit?: (max: number, blocked: boolean) => void;
  /** A3 and A4: right click on a result of a Google page. */
  onResultSite?: (what: 'only' | 'hide' | 'star', host: string) => void;
  onTable?: (wc: WebContents, at: { x: number; y: number }, save: boolean) => void;
  /** Side panel view to lay out next to the pages (E1). */
  panelProvider?: () => { view: WebContentsView; bounds: Rect } | null;

  constructor(private win: BrowserWindow, private preloadPath: string, private onChange: () => void) {
    TabManager.all.add(this);
    this.timers = [setInterval(() => this.sleepIdle(), 60_000).unref(), setInterval(() => this.enforceMemory(), 20_000).unref()];
    this.limitNetwork();
    settings.on('change', this.onSetting);
  }

  private onSetting = (key: string): void => {
    if (key === 'tabs.netLimit' || key === '*') this.limitNetwork();
    if (key === 'tabs.isolated' || key === 'tabs.spaces' || key === 'tabs.spacesEnabled' || key === '*') for (const tab of [...this.tabs]) this.reseat(tab);
  };

  // ---- workspaces (S1) ----------------------------------------------------

  spaceNames(): string[] {
    if (!settings.get<boolean>('tabs.spacesEnabled')) return [''];
    const names = [...new Set(settings.get<string>('tabs.spaces').split(',').map(x => x.trim().slice(0, 24)).filter(Boolean))].slice(0, 8);
    return names.length ? names : [''];
  }

  currentSpace(): string {
    const names = this.spaceNames();
    return names.includes(this.space) ? this.space : names[0];
  }

  /** A tab whose workspace was renamed or removed shows up in the first one. */
  private spaceOf(tab: Tab): string {
    const names = this.spaceNames();
    return names.includes(tab.space ?? '') ? tab.space! : names[0];
  }

  private partFor(tab: Tab): string | undefined {
    return tab.state.private ? undefined : partitionOf(this.spaceOf(tab));
  }

  /** B1: a page cannot change its session, so a tab that now belongs to another one is loaded again there. */
  private reseat(tab: Tab): void {
    if (this.partFor(tab) === tab.part) return;
    const wc = this.alive(tab);
    if (!wc) {
      tab.part = this.partFor(tab);
      return;
    }
    tab.state.url = wc.getURL() || tab.state.url;
    this.detach(tab.view);
    wc.close();
    this.wake(tab);
    this.layout();
    this.emit();
  }

  /** The tabs of the current workspace, in strip order. */
  private mine(): Tab[] {
    const space = this.currentSpace();
    return this.tabs.filter(x => this.spaceOf(x) === space);
  }

  /** K4: a workspace can have its own theme. */
  private announceSpace(): void {
    if (!this.guest) themes.spaceChanged(this.currentSpace());
  }

  switchSpace(name: string): void {
    if (!this.spaceNames().includes(name)) return;
    this.space = name;
    this.announceSpace();
    this.split = null;
    const last = this.mine().sort((a, b) => b.lastActive - a.lastActive)[0];
    if (last) this.activate(last.id);
    else this.create(NEWTAB_URL);
  }

  moveToSpace(id: number, name: string): void {
    const tab = this.get(id);
    if (!tab || !this.spaceNames().includes(name) || this.spaceOf(tab) === name) return;
    tab.space = name;
    tab.state.groupId = '';
    this.dropFromSplit(id);
    this.pruneGroups();
    this.reseat(tab);
    if (this.activeId !== id) {
      this.layout();
      return this.emit();
    }
    const next = this.mine()[0];
    if (next) this.activate(next.id);
    else this.create(NEWTAB_URL);
  }

  /** Every tab of this window, whatever its workspace. */
  allStates(): TabState[] {
    return this.tabs.map(x => ({ ...x.state }));
  }

  /** S4: the current workspace's tabs, most recently used first. */
  blockedOn(id = this.activeId): [string, number][] {
    return [...(this.get(id)?.blockedHosts ?? [])].sort((a, b) => b[1] - a[1]);
  }

  /** M1: tabs, in any workspace, that have media to control. */
  mediaTabs(): { id: number; title: string; muted: boolean; wc: WebContents }[] {
    return this.tabs.flatMap(t => {
      const wc = this.alive(t);
      return wc && (t.media || t.state.audible) ? [{ id: t.id, title: t.state.title, muted: t.state.muted, wc }] : [];
    });
  }

  recent(): TabState[] {
    return this.mine().sort((a, b) => Number(b.id === this.activeId) - Number(a.id === this.activeId) || b.lastActive - a.lastActive).map(x => ({ ...x.state }));
  }

  thumbOf(id: number): string {
    return this.thumbs.get(id) ?? '';
  }

  get lang(): Lang {
    return settings.get<Lang>('general.language');
  }

  // ---- lifecycle ---------------------------------------------------------

  private makeView(priv = false, part?: string): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        ...(priv ? { partition: PRIVATE_PARTITION } : part ? { partition: part } : {}),
        preload: this.preloadPath,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        plugins: true, // Chromium's built-in PDF viewer
        autoplayPolicy: settings.get<boolean>('media.blockAutoplay') ? 'document-user-activation-required' : 'no-user-gesture-required',
        safeDialogs: true,
        spellcheck: settings.get<boolean>('advanced.spellcheck'),
        scrollBounce: false,
      },
    });
    view.setBackgroundColor('#00000000');
    return view;
  }

  create(url = NEWTAB_URL, opts: { active?: boolean; afterId?: number; groupId?: string; sleeping?: boolean; title?: string; private?: boolean; force?: boolean; space?: string } = {}): number {
    // A4: at the limit the user is told, and if they asked for it no new tab opens.
    const max = settings.get<number>('tabs.limit');
    if (max > 0 && !opts.force && !opts.sleeping && this.tabs.length >= max) {
      const block = settings.get<boolean>('tabs.limitBlock') && this.activeId >= 0;
      this.onLimit?.(max, block);
      if (block) return this.activeId;
    }
    const opener = this.get(opts.afterId ?? -1);
    const priv = (this.guest || (opts.private ?? opener?.state.private ?? false)) && settings.get<boolean>('tabs.private');
    // A page opened by a tab stays in that tab's workspace, and so in its session.
    const space = opts.space && this.spaceNames().includes(opts.space) ? opts.space : opener ? this.spaceOf(opener) : this.currentSpace();
    const part = priv ? undefined : partitionOf(space);
    const view = this.makeView(priv, part);
    const id = nextTabId++;
    const tab: Tab = {
      id,
      view,
      part,
      lastActive: Date.now(),
      state: {
        id, title: t(this.lang, 'newTab'), url, favicon: '', loading: false, canGoBack: false,
        canGoForward: false, audible: false, muted: false, pinned: false, crashed: false, zoom: 1,
        sleeping: false, groupId: priv ? '' : opts.groupId ?? opener?.state.groupId ?? '', private: priv, blocked: 0, speed: 1, volume: 1,
        openerId: opener?.id,
      },
    };

    tab.space = space;
    const afterIdx = this.tabs.findIndex(x => x.id === (opts.afterId ?? -1));
    if (afterIdx >= 0 && settings.get<boolean>('tabs.openNextToCurrent')) this.tabs.splice(afterIdx + 1, 0, tab);
    else this.tabs.push(tab);
    if (opts.sleeping && opts.active === false) {
      // Restored background tabs start asleep: no page is loaded until they are opened.
      tab.state.sleeping = true;
      tab.state.title = opts.title || url;
      view.webContents.close();
      this.emit();
      return id;
    }
    this.wireTracked(tab);
    view.webContents.loadURL(url).catch(() => {});
    if (opts.active !== false || this.activeId < 0) this.activate(id);
    else this.emit();
    return id;
  }

  /** wire(), remembering the listeners it added so the tab can later be handed to another window. */
  private wireTracked(tab: Tab): void {
    const wc = tab.view.webContents;
    const list = (n: string) => wc.rawListeners(n as never) as ((...a: unknown[]) => void)[];
    const before = new Map(wc.eventNames().map(n => [String(n), new Set(list(String(n)))]));
    this.wire(tab);
    const added = wc.eventNames().map(String).flatMap(n => list(n).filter(l => !before.get(n)?.has(l)).map(l => [n, l] as const));
    this.unwire.set(tab.id, () => {
      for (const [n, l] of added) wc.removeListener(n as never, l as never);
    });
  }

  /** Takes a tab out without closing its page. Not possible for the only tab. */
  release(id: number, allowLast = false): Tab | undefined {
    const idx = this.tabs.findIndex(x => x.id === id);
    if (idx < 0 || (this.tabs.length < 2 && !allowLast)) return undefined;
    const [tab] = this.tabs.splice(idx, 1);
    this.dropFromSplit(id);
    this.detach(tab.view);
    this.unwire.get(id)?.();
    this.unwire.delete(id);
    this.pruneGroups();
    if (this.activeId === id && this.tabs.length) this.activate((this.mine()[0] ?? this.tabs[0]).id);
    else {
      this.layout();
      this.emit();
    }
    return tab;
  }

  /** Receives a tab released by another window; history, scroll position and forms stay as they were. */
  adopt(tab: Tab): void {
    tab.state.groupId = '';
    tab.space = this.currentSpace();
    this.tabs.push(tab);
    if (!tab.state.sleeping) this.wireTracked(tab);
    this.reseat(tab);
    this.activate(tab.id);
  }

  private wire(tab: Tab): void {
    const wc = tab.view.webContents;
    const s = tab.state;
    this.onContentsCreated?.(wc);
    watchBluetooth(wc);
    wc.on('will-prevent-unload', event => {
      const tr = settings.get('general.language') === 'tr';
      const leave = dialog.showMessageBoxSync(this.win, {
        type: 'question',
        buttons: tr ? ['Sayfadan ayrıl', 'Sayfada kal'] : ['Leave page', 'Stay'],
        defaultId: 1,
        cancelId: 1,
        message: tr ? 'Bu sayfadan ayrılmak istiyor musun?' : 'Leave this page?',
        detail: tr ? 'Kaydedilmemiş değişiklikler kaybolabilir.' : 'Changes you made may not be saved.',
      }) === 0;
      if (leave) event.preventDefault();
      else tab.keep?.();
    });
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
      if (!s.private) setTimeout(() => !wc.isDestroyed() && fulltext.capture(wc), 1500);
      setTimeout(() => void this.capture(tab), 800);
    });
    wc.on('dom-ready', () => {
      this.onPageReady?.(wc);
      installPeek(wc, url => this.onPeek?.(url, s.private, tab.part));
      if (!s.private) sitePrefs.applyText(wc);
      this.throttle(wc);
      elementHider.apply(wc);
      if (!s.private) highlights.apply(wc);
      if (!s.private) stickies.apply(wc, settings.get('general.language') === 'tr');
      if (!s.private) extensions.apply(wc);
      if (s.speed !== 1 || s.volume !== 1) applyMedia(wc, s.speed, s.volume);
      viewJson(wc);
    });
    wc.on('page-title-updated', (_e, title) => {
      s.title = title;
      if (!isInternal(s.url) && !s.private) history.updateTitle(wc.getURL(), title);
      this.emit();
    });
    wc.on('page-favicon-updated', (_e, icons) => {
      s.favicon = icons[0] ?? '';
      this.emit();
    });
    wc.on('did-navigate', (_e, url) => {
      s.favicon = '';
      if (isInternal(url)) s.title = this.internalTitle(url);
      s.blocked = 0;
      tab.blockedHosts = undefined;
      tab.media = false;
      if (!s.private) {
        history.record(url, wc.getTitle());
        stats.page(url);
      }
      if (/^https?:/.test(url)) s.zoom = (settings.get<boolean>('sites.rememberZoom') && !s.private && sitePrefs.get(url).zoom) || Number(settings.get<string>('sites.defaultZoom')) / 100 || 1;
      else s.zoom = 1;
      this.applyZoom(tab);
      sync();
    });
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame) return;
      if (!s.private) history.record(url, wc.getTitle());
      sync();
    });
    wc.on('audio-state-changed', sync);
    wc.on('media-started-playing', () => {
      tab.media = true;
      this.emit();
    });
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
    wc.on('focus', () => {
      // In split view the focused pane becomes the active tab.
      if (this.activeId !== tab.id && this.inSplit(tab.id)) {
        this.activeId = tab.id;
        tab.lastActive = Date.now();
        this.emit();
      }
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
      } else if (/^mailto:/i.test(details.url)) this.openMail(details.url, tab.id);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      // Sites may not navigate a tab into internal pages.
      if (isInternal(url) && !isInternal(wc.getURL())) e.preventDefault();
      if (/^mailto:/i.test(url)) {
        e.preventDefault();
        this.openMail(url, tab.id);
      }
    });
  }

  /** A5: mail links open the chosen mail service, or the program Windows has for them. */
  private openMail(link: string, afterId: number): void {
    const service = settings.get<string>('general.mailto');
    if (service === 'system') void shell.openExternal(link.slice(0, 2000)).catch(() => {});
    else this.create(composeUrl(link, service), { afterId });
  }

  private internalTitle(url: string): string {
    const host = new URL(url).hostname;
    const map: Record<string, Parameters<typeof t>[1]> = {
      newtab: 'newTab', settings: 'settings', history: 'history', bookmarks: 'bookmarks', downloads: 'downloads', sessions: 'sessions',
      shot: 'screenshot', reader: 'reader', notes: 'notes', tasks: 'taskManager', stats: 'statistics',
    };
    return map[host] ? t(this.lang, map[host]) : 'Zelvo';
  }

  private alive(tab: Tab | undefined): WebContents | undefined {
    if (!tab || tab.state.sleeping) return undefined;
    const wc = tab.view.webContents;
    return !wc || wc.isDestroyed() ? undefined : wc;
  }

  close(id: number): void {
    const idx = this.tabs.findIndex(x => x.id === id);
    if (idx < 0) return;
    if (this.tabs[idx].state.locked) return void this.onAction?.('tab.lockedNotice');
    // H2: let a page with unsaved work ask first. A second close, or a page that does not answer, closes anyway.
    const pending = this.tabs[idx];
    const live = this.alive(pending);
    if (live && !pending.unloading && /^(https?|file):/.test(live.getURL())) {
      pending.unloading = true;
      const gone = () => {
        clearTimeout(timer);
        this.close(id);
      };
      const timer = setTimeout(() => {
        live.removeListener('destroyed', gone);
        this.close(id);
      }, 3000);
      pending.keep = () => {
        clearTimeout(timer);
        live.removeListener('destroyed', gone);
        pending.unloading = false;
      };
      live.once('destroyed', gone);
      live.close({ waitForBeforeUnload: true });
      return;
    }
    const at = this.mine().findIndex(x => x.id === id);
    const [tab] = this.tabs.splice(idx, 1);
    const url = live ? live.getURL() : tab.state.url;
    if (url && url !== NEWTAB_URL && !tab.state.private) {
      this.closedStack.push(url);
      if (this.closedStack.length > 25) this.closedStack.shift();
    }
    this.dropFromSplit(id);
    this.detach(tab.view);
    this.alive(tab)?.close();
    this.pruneGroups();
    if (tab.state.private && !TabManager.anyPrivate()) this.clearPrivate();
    const rest = this.mine();
    if (!rest.length) {
      this.create(NEWTAB_URL);
      return;
    }
    if (this.activeId === id) {
      const next = rest[Math.min(Math.max(at, 0), rest.length - 1)];
      this.activate(next.id);
    } else {
      this.layout();
      this.emit();
    }
  }

  /** Forget everything the private session stored once its last tab is gone. */
  private static anyPrivate(): boolean {
    return [...TabManager.all].some(m => m.tabs.some(x => x.state.private));
  }

  clearPrivate(): void {
    const ses = session.fromPartition(PRIVATE_PARTITION);
    ses.clearStorageData().catch(() => {});
    ses.clearCache().catch(() => {});
    ses.clearAuthCache().catch(() => {});
  }

  hasPrivate(): boolean {
    return this.tabs.some(x => x.state.private);
  }

  private static hostOf(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  /** B2: puts tabs of the same site, two or more, into one group named after the site. Returns the number of groups made. */
  groupBySite(): number {
    const by = new Map<string, Tab[]>();
    for (const t of this.mine()) {
      if (t.state.pinned || t.state.groupId || t.state.private) continue;
      const h = TabManager.hostOf(t.state.url);
      if (h) by.set(h, [...(by.get(h) ?? []), t]);
    }
    let made = 0;
    for (const [host, list] of by) {
      if (list.length < 2) continue;
      const gid = this.createGroup(list[0].id, host);
      for (const t of list.slice(1)) this.addToGroup(t.id, gid);
      made++;
    }
    this.onChange();
    return made;
  }

  /** B5: sorts the tabs  /** B5: sorts the tabs that are neither pinned nor in a group, in the slots they already occupy. */
  sortTabs(by: 'site' | 'title'): void {
    const slots = this.tabs.map((t, i) => [t, i] as const).filter(([t]) => this.mine().includes(t) && !t.state.pinned && !t.state.groupId);
    const keyOf = (t: Tab) => (by === 'site' ? TabManager.hostOf(t.state.url) + ' ' + t.state.title : t.state.title || t.state.url).toLocaleLowerCase();
    const sorted = slots.map(([t]) => t).sort((a, b) => keyOf(a).localeCompare(keyOf(b), 'tr'));
    slots.forEach(([, i], n) => { this.tabs[i] = sorted[n]; });
    this.onChange();
  }

  closeOthers(id: number): void {
    for (const tab of this.mine()) if (tab.id !== id && !tab.state.pinned) this.close(tab.id);
  }

  closeToRight(id: number): void {
    const list = this.mine();
    const idx = list.findIndex(x => x.id === id);
    for (const tab of list.slice(idx + 1)) if (!tab.state.pinned) this.close(tab.id);
  }

  reopenClosed(): void {
    const url = this.closedStack.pop();
    if (url) this.create(url);
  }

  /** S2: newest first. */
  recentlyClosed(): string[] {
    return [...this.closedStack].reverse();
  }

  /** S3: closes later copies of the same address; pinned and private tabs are left alone. */
  closeDuplicates(): number {
    const active = this.active()?.id;
    const urlOf = (t: Tab) => (t.state.sleeping ? t.state.url : t.view.webContents.getURL() || t.state.url);
    const seen = new Set<string>();
    // The active tab goes first, so it is the copy that survives.
    const ordered = this.mine().sort((a, b) => Number(b.id === active || b.state.pinned) - Number(a.id === active || a.state.pinned));
    const extra: number[] = [];
    for (const t of ordered) {
      if (t.state.private) continue;
      const url = urlOf(t);
      if (seen.has(url) && !t.state.pinned) extra.push(t.id);
      seen.add(url);
    }
    for (const id of extra) this.close(id);
    return extra.length;
  }

  duplicate(id: number): void {
    const tab = this.get(id);
    if (tab) this.create(tab.state.url, { afterId: id });
  }

  private async capture(tab: Tab): Promise<void> {
    const wc = this.alive(tab);
    if (!wc || !this.attached.has(tab.view)) return;
    try {
      const img = await wc.capturePage();
      if (!img.isEmpty()) this.thumbs.set(tab.id, img.resize({ width: 320 }).toDataURL());
    } catch {
      /* the page is not painting */
    }
  }

  /** T5: what a tab looked like when it was last on screen. */
  async thumbnail(id: number): Promise<{ title: string; url: string; image: string; active: boolean } | null> {
    const tab = this.get(id);
    if (!tab) return null;
    return { title: tab.state.title, url: tab.state.url, image: this.thumbs.get(id) ?? '', active: id === this.activeId };
  }

  activate(id: number): void {
    const tab = this.get(id);
    if (!tab) return;
    const prev = this.get(this.activeId);
    if (prev && prev !== tab) void this.capture(prev);
    if (tab.state.sleeping) this.wake(tab);
    this.space = this.spaceOf(tab);
    this.announceSpace();
    this.activeId = id;
    tab.lastActive = Date.now();
    this.layout();
    if (!this.frozen) tab.view.webContents.focus();
    this.emit();
  }

  activateRelative(delta: number): void {
    const visible = this.mine().filter(x => !this.isCollapsed(x) || x.id === this.activeId);
    const idx = visible.findIndex(x => x.id === this.activeId);
    if (idx < 0) return;
    this.activate(visible[(idx + delta + visible.length) % visible.length].id);
  }

  activateIndex(i: number): void {
    const list = this.mine();
    const tab = i === 8 ? list[list.length - 1] : list[i];
    if (tab) this.activate(tab.id);
  }

  move(id: number, toIndex: number): void {
    const idx = this.tabs.findIndex(x => x.id === id);
    if (idx < 0) return;
    const [tab] = this.tabs.splice(idx, 1);
    // toIndex counts the tabs shown in the strip, which are only this workspace's.
    const list = this.mine();
    const at = Math.max(0, toIndex);
    const to = at < list.length ? this.tabs.indexOf(list[at]) : list.length ? this.tabs.indexOf(list[list.length - 1]) + 1 : this.tabs.length;
    this.tabs.splice(to, 0, tab);
    // Dropping a tab between two tabs of a group joins that group; outside of groups leaves it.
    const left = this.tabs[to - 1]?.state.groupId ?? '';
    const right = this.tabs[to + 1]?.state.groupId ?? '';
    if (left && left === right) tab.state.groupId = left;
    else if (tab.state.groupId && tab.state.groupId !== left && tab.state.groupId !== right) tab.state.groupId = '';
    this.pruneGroups();
    this.emit();
  }

  /** A1-A3: the user's own name, color and lock for a tab. */
  setMark(id: number, mark: { name?: string; color?: string; locked?: boolean; note?: string }): void {
    const tab = this.get(id);
    if (!tab) return;
    Object.assign(tab.state, mark);
    this.emit();
  }

  togglePin(id: number): void {
    const tab = this.get(id);
    if (!tab) return;
    tab.state.pinned = !tab.state.pinned;
    if (tab.state.pinned) tab.state.groupId = '';
    this.tabs.sort((a, b) => Number(b.state.pinned) - Number(a.state.pinned));
    this.pruneGroups();
    this.emit();
  }

  toggleMute(id: number): void {
    const tab = this.get(id);
    const wc = this.alive(tab);
    if (!tab || !wc) return;
    wc.setAudioMuted(!wc.isAudioMuted());
    tab.state.muted = wc.isAudioMuted();
    this.emit();
  }

  // ---- sleeping tabs (A3) -------------------------------------------------

  sleep(id: number): void {
    const tab = this.get(id);
    const wc = this.alive(tab);
    if (!tab || !wc || this.isVisible(tab) || tab.state.audible) return;
    const url = wc.getURL();
    if (!url || !canSleep(url)) return;
    try {
      tab.sleepData = { entries: wc.navigationHistory.getAllEntries(), index: wc.navigationHistory.getActiveIndex() };
    } catch {
      tab.sleepData = undefined;
    }
    tab.state.url = url;
    tab.state.sleeping = true;
    tab.state.loading = false;
    this.detach(tab.view);
    wc.close();
    this.emit();
  }

  private wake(tab: Tab): void {
    tab.part = this.partFor(tab);
    tab.view = this.makeView(tab.state.private, tab.part);
    tab.state.sleeping = false;
    this.wireTracked(tab);
    const wc = tab.view.webContents;
    const data = tab.sleepData;
    tab.sleepData = undefined;
    if (data && data.entries.length && typeof wc.navigationHistory.restore === 'function') {
      wc.navigationHistory.restore({ entries: data.entries, index: data.index }).catch(() => wc.loadURL(tab.state.url).catch(() => {}));
    } else {
      wc.loadURL(tab.state.url).catch(() => {});
    }
  }

  private sleepIdle(): void {
    if (!settings.get<boolean>('tabs.sleepEnabled')) return;
    const limit = Date.now() - settings.get<number>('tabs.sleepMinutes') * 60_000;
    const pinnedToo = settings.get<boolean>('tabs.sleepPinned');
    for (const tab of this.tabs) {
      if (tab.state.sleeping || tab.lastActive > limit) continue;
      if (tab.state.pinned && !pinnedToo) continue;
      this.sleep(tab.id);
    }
  }

  /** M9: one background tab per round, oldest first, while the whole app is over the limit. */
  private enforceMemory(): void {
    const limit = settings.get<number>('tabs.memoryLimit');
    const over = limit > 0 && app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024 > limit;
    // When the computer itself is short of memory, tabs left alone for five minutes go to sleep early.
    const tight = !over && settings.get<boolean>('tabs.sleepEnabled') && os.freemem() / os.totalmem() < 0.1;
    if (!over && !tight) return;
    const oldest = this.tabs
      .filter(t => (over || t.lastActive < Date.now() - 300_000) && !t.state.sleeping && !t.state.pinned && !t.state.audible && !this.isVisible(t) && canSleep(t.state.url))
      .sort((a, b) => a.lastActive - b.lastActive)[0];
    if (oldest) this.sleep(oldest.id);
  }

  private limitNetwork(): void {
    for (const t of this.tabs) {
      const wc = this.alive(t);
      if (wc) this.throttle(wc);
    }
  }

  /** Chromium's own network emulation, per tab (session-wide emulation does not throttle). */
  private throttle(wc: WebContents): void {
    const bytes = settings.get<number>('tabs.netLimit') * 1024;
    try {
      if (!wc.debugger.isAttached()) {
        if (!bytes) return;
        wc.debugger.attach('1.3');
      }
      if (!bytes) return void wc.debugger.detach();
      void wc.debugger.sendCommand('Network.enable').then(() =>
        wc.debugger.sendCommand('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: bytes, uploadThroughput: bytes }),
      ).catch(() => {});
    } catch {
      /* developer tools may already hold the debugger */
    }
  }

  // ---- tab groups (A2) ----------------------------------------------------

  private pruneGroups(): void {
    this.groups = this.groups.filter(g => this.tabs.some(x => x.state.groupId === g.id));
  }

  private isCollapsed(tab: Tab): boolean {
    const g = tab.state.groupId ? this.groups.find(x => x.id === tab.state.groupId) : undefined;
    return !!g?.collapsed;
  }

  groupList(): TabGroup[] {
    return this.groups.map(g => ({ ...g }));
  }

  createGroup(tabId: number, name = ''): string {
    const tab = this.get(tabId);
    if (!tab) return '';
    const used = new Set(this.groups.map(g => g.color));
    const color = GROUP_COLORS.find(c => !used.has(c)) ?? GROUP_COLORS[this.groups.length % GROUP_COLORS.length];
    const g: TabGroup = { id: crypto.randomUUID(), name, color, collapsed: false };
    this.groups.push(g);
    this.addToGroup(tabId, g.id);
    return g.id;
  }

  addToGroup(tabId: number, groupId: string): void {
    const tab = this.get(tabId);
    if (!tab || !this.groups.some(g => g.id === groupId)) return;
    tab.state.pinned = false;
    tab.state.groupId = groupId;
    // keep group members next to each other
    const idx = this.tabs.indexOf(tab);
    this.tabs.splice(idx, 1);
    let last = -1;
    this.tabs.forEach((x, i) => {
      if (x.state.groupId === groupId) last = i;
    });
    this.tabs.splice(last >= 0 ? last + 1 : Math.min(idx, this.tabs.length), 0, tab);
    this.pruneGroups();
    this.emit();
  }

  removeFromGroup(tabId: number): void {
    const tab = this.get(tabId);
    if (!tab) return;
    const gid = tab.state.groupId;
    tab.state.groupId = '';
    // move it right after the group
    const idx = this.tabs.indexOf(tab);
    this.tabs.splice(idx, 1);
    let last = idx - 1;
    this.tabs.forEach((x, i) => {
      if (x.state.groupId === gid) last = i;
    });
    this.tabs.splice(last + 1, 0, tab);
    this.pruneGroups();
    this.emit();
  }

  updateGroup(groupId: string, patch: Partial<Pick<TabGroup, 'name' | 'color' | 'collapsed'>>): void {
    const g = this.groups.find(x => x.id === groupId);
    if (!g) return;
    if (typeof patch.name === 'string') g.name = patch.name.slice(0, 60);
    if (typeof patch.color === 'string' && GROUP_COLORS.includes(patch.color)) g.color = patch.color;
    if (typeof patch.collapsed === 'boolean') {
      g.collapsed = patch.collapsed;
      const active = this.active();
      if (g.collapsed && active?.state.groupId === g.id) {
        const other = this.tabs.find(x => x.state.groupId !== g.id && !this.isCollapsed(x));
        if (other) this.activate(other.id);
        else g.collapsed = false;
      }
    }
    this.emit();
  }

  closeGroup(groupId: string): void {
    for (const tab of this.tabs.filter(x => x.state.groupId === groupId)) this.close(tab.id);
  }

  ungroup(groupId: string): void {
    for (const tab of this.tabs) if (tab.state.groupId === groupId) tab.state.groupId = '';
    this.pruneGroups();
    this.emit();
  }

  // ---- split view (A4) ----------------------------------------------------

  splitWith(otherId?: number): void {
    const active = this.active();
    if (!active) return;
    let b = otherId && otherId !== active.id ? otherId : -1;
    if (b < 0) b = this.create(NEWTAB_URL, { active: false, afterId: active.id });
    this.split = { a: active.id, b, ratio: this.split?.ratio ?? 0.5, more: [] };
    const tb = this.get(b);
    if (tb?.state.sleeping) this.wake(tb);
    this.layout();
    this.emit();
  }

  /** S2: up to four pages side by side; the third and fourth share the width equally. */
  splitAdd(): boolean {
    const active = this.active();
    if (!active) return false;
    if (!this.split || !this.inSplit(active.id)) {
      this.splitWith();
      return true;
    }
    if (this.split.more.length >= 2) return false;
    this.split.more.push(this.create(NEWTAB_URL, { active: false, afterId: active.id }));
    this.layout();
    this.emit();
    return true;
  }

  inSplit(id: number): boolean {
    return !!this.split && (this.split.a === id || this.split.b === id || this.split.more.includes(id));
  }

  private dropFromSplit(id: number): void {
    const sp = this.split;
    if (!sp || !this.inSplit(id)) return;
    if (sp.more.includes(id)) sp.more = sp.more.filter(x => x !== id);
    else if (sp.more.length) {
      const next = sp.more.shift()!;
      if (sp.a === id) sp.a = next;
      else sp.b = next;
    } else this.split = null;
  }

  unsplit(): void {
    this.split = null;
    this.layout();
    this.emit();
  }

  swapSplit(): void {
    if (!this.split) return;
    this.split = { ...this.split, a: this.split.b, b: this.split.a };
    this.layout();
    this.emit();
  }

  setSplitRatio(r: number): void {
    if (!this.split) return;
    this.split.ratio = Math.min(0.85, Math.max(0.15, r));
    this.layout();
  }

  // ---- navigation ---------------------------------------------------------

  get(id: number): Tab | undefined {
    return this.tabs.find(x => x.id === id);
  }

  active(): Tab | undefined {
    return this.get(this.activeId);
  }

  activeContents(): WebContents | undefined {
    return this.alive(this.active());
  }

  navigate(input: string, id = this.activeId): void {
    const tab = this.get(id);
    if (!tab) return;
    if (tab.state.sleeping) this.wake(tab);
    const { url } = resolveInput(input, filtersFromSettings(settings.all()));
    tab.view.webContents.loadURL(url).catch(() => {});
    tab.view.webContents.focus();
  }

  openInActiveOrNew(url: string): void {
    const tab = this.active();
    const cur = tab ? this.alive(tab)?.getURL() ?? '' : '';
    if (tab && (cur === NEWTAB_URL || !cur)) this.navigate(url);
    else this.create(url, { afterId: this.activeId });
  }

  /** Opens an internal page, reusing an existing tab that shows it. */
  openInternal(page: string, hash = ''): void {
    const target = `zelvo://${page}/`;
    const existing = this.tabs.find(x => x.state.url.startsWith(target));
    if (existing) {
      this.activate(existing.id);
      if (hash) this.alive(existing)?.loadURL(target + hash);
    } else this.openInActiveOrNew(target + hash);
  }

  back(id = this.activeId): void {
    const wc = this.alive(this.get(id));
    if (wc?.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  }

  forward(id = this.activeId): void {
    const wc = this.alive(this.get(id));
    if (wc?.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  }

  reload(id = this.activeId, hard = false): void {
    const tab = this.get(id);
    if (tab?.state.sleeping) return this.activate(id);
    const wc = this.alive(tab);
    if (!wc) return;
    if (hard) wc.reloadIgnoringCache();
    else wc.reload();
  }

  stop(id = this.activeId): void {
    this.alive(this.get(id))?.stop();
  }

  // ---- per-site text (L6) ------------------------------------------------------
  private siteTextMenu(tab: Tab): Electron.MenuItemConstructorOptions {
    const tr = settings.get('general.language') === 'tr';
    const wc = this.alive(tab)!;
    const p = sitePrefs.get(tab.state.url);
    const host = new URL(tab.state.url).hostname.replace(/^www\./, '');
    const apply = (patch: { font?: string; size?: number }) => {
      sitePrefs.set(tab.state.url, patch);
      sitePrefs.applyText(wc);
    };
    return {
      label: tr ? `Bu sitede yazı (${host})` : `Text on this site (${host})`,
      submenu: [
        { label: tr ? 'Sitenin yazı tipi' : "Site's own font", type: 'radio', checked: !p.font, click: () => apply({ font: '' }) },
        ...FONTS.map(f => ({ label: f[tr ? 'tr' : 'en'], type: 'radio' as const, checked: p.font === f.id, click: () => apply({ font: f.id }) })),
        { type: 'separator' },
        ...SIZES.map(n => ({ label: (tr ? 'Yazı boyutu %' : 'Text size ') + n + (tr ? '' : '%'), type: 'radio' as const, checked: (p.size ?? 100) === n, click: () => apply({ size: n }) })),
      ],
    };
  }

  // ---- zoom & find ----------------------------------------------------------

  private applyZoom(tab: Tab): void {
    this.alive(tab)?.setZoomFactor(tab.state.zoom);
  }

  zoom(dir: 1 | -1 | 0): void {
    const tab = this.active();
    if (!tab) return;
    if (dir === 0) tab.state.zoom = 1;
    else {
      const cur = tab.state.zoom;
      const next = dir > 0 ? ZOOM_STEPS.find(z => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find(z => z < cur - 0.001);
      tab.state.zoom = next ?? cur;
    }
    if (settings.get<boolean>('sites.rememberZoom') && !tab.state.private) sitePrefs.set(tab.state.url, { zoom: Math.abs(tab.state.zoom - (Number(settings.get<string>('sites.defaultZoom')) / 100 || 1)) < 0.001 ? 1 : tab.state.zoom });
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

  private isVisible(tab: Tab): boolean {
    return this.visibleTabs().includes(tab);
  }

  private visibleTabs(): Tab[] {
    const active = this.active();
    if (!active) return [];
    if (this.split && !this.htmlFullscreen && this.inSplit(active.id)) {
      return [this.split.a, this.split.b, ...this.split.more].map(id => this.get(id)).filter((x): x is Tab => !!x && !x.state.sleeping);
    }
    return [active];
  }

  private detach(view: WebContentsView): void {
    if (this.attached.has(view)) {
      this.win.contentView.removeChildView(view);
      this.attached.delete(view);
    }
  }

  /** Pages load behind the start animation and appear when it ends. */
  holdViews(ms: number): void {
    this.held = true;
    setTimeout(() => {
      this.held = false;
      if (this.win.isDestroyed()) return;
      this.layout();
      const wc = this.activeContents();
      if (!this.locked && wc && !wc.getURL().startsWith('zelvo://')) wc.focus();
    }, ms);
  }

  private held = false;

  layout(): void {
    const visible = this.held || this.frozen || this.locked ? [] : this.visibleTabs();
    const want = new Set(visible.map(x => x.view));
    const panel = this.held || this.frozen || this.locked || this.htmlFullscreen ? null : this.panelProvider?.() ?? null;
    if (panel) want.add(panel.view);
    for (const v of [...this.attached]) if (!want.has(v)) this.detach(v);
    for (const v of want) {
      if (!this.attached.has(v)) {
        this.win.contentView.addChildView(v);
        this.attached.add(v);
      }
    }
    if (panel) panel.view.setBounds(panel.bounds);
    if (!visible.length) return;
    if (this.htmlFullscreen) {
      const [w, h] = this.win.getContentSize();
      visible[0].view.setBounds({ x: 0, y: 0, width: w, height: h });
      return;
    }
    const b = this.bounds;
    if (visible.length > 2) {
      // Three in a row, or four in two rows.
      const cols = visible.length === 4 ? 2 : 3;
      const rows = Math.ceil(visible.length / cols);
      const w = Math.floor((b.width - SPLIT_GAP * (cols - 1)) / cols);
      const h = Math.floor((b.height - SPLIT_GAP * (rows - 1)) / rows);
      visible.forEach((t, i) => t.view.setBounds({ x: b.x + (i % cols) * (w + SPLIT_GAP), y: b.y + Math.floor(i / cols) * (h + SPLIT_GAP), width: w, height: h }));
    } else if (visible.length === 2 && this.split) {
      const wa = Math.round((b.width - SPLIT_GAP) * this.split.ratio);
      visible[0].view.setBounds({ x: b.x, y: b.y, width: wa, height: b.height });
      visible[1].view.setBounds({ x: b.x + wa + SPLIT_GAP, y: b.y, width: b.width - wa - SPLIT_GAP, height: b.height });
    } else visible[0].view.setBounds(b);
  }

  /**
   * Temporarily hides the pages so that UI popups (menus, suggestions) can be drawn above them.
   * Returns a snapshot of the content area so the UI can show it underneath the popup.
   */
  async freeze(): Promise<{ x: number; y: number; width: number; height: number; data: string }[]> {
    if (!this.active() || this.frozen || this.locked) return [];
    const shots: { x: number; y: number; width: number; height: number; data: string }[] = [];
    const views = this.visibleTabs().map(t => t.view);
    const panel = this.panelProvider?.();
    if (panel && this.attached.has(panel.view)) views.push(panel.view);
    for (const view of views) {
      try {
        const img = await view.webContents.capturePage();
        const b = view.getBounds();
        if (!img.isEmpty()) shots.push({ x: b.x - this.bounds.x, y: b.y - this.bounds.y, width: b.width, height: b.height, data: img.toDataURL() });
      } catch {
        /* ignore */
      }
    }
    this.frozen = true;
    this.layout();
    return shots;
  }

  /** D5: hides every page while the lock screen is shown. */
  setLocked(on: boolean): void {
    this.locked = on;
    if (on) for (const tab of this.tabs) this.alive(tab)?.setAudioMuted(true);
    else for (const tab of this.tabs) this.alive(tab)?.setAudioMuted(tab.state.muted);
    this.layout();
  }

  unfreeze(): void {
    if (!this.frozen) return;
    this.frozen = false;
    this.layout();
  }

  // ---- state ----------------------------------------------------------------

  snapshot(): TabsSnapshot {
    return {
      // G2: a colour chosen for the site shows on its tabs unless the tab has its own.
      tabs: this.mine().map(x => ({ ...x.state, color: x.state.color ?? (x.state.private ? undefined : sitePrefs.get(x.state.url).color) })),
      space: this.currentSpace(),
      isolated: isIsolated(this.currentSpace()),
      media: this.tabs.some(x => !x.state.sleeping && (x.media || x.state.audible)),
      activeId: this.activeId,
      groups: this.groupList(),
      split: this.split ? { a: this.split.a, b: this.split.b, ratio: this.split.ratio, more: [...this.split.more] } : null,
    };
  }

  urls(): string[] {
    return this.tabs.filter(x => !x.state.private).map(x => x.state.url).filter(u => u && !u.startsWith('zelvo://error'));
  }

  /** Serializable layout for session saving (A5). */
  sessionData(): { url: string; title: string; pinned: boolean; group: string; space: string; name?: string; color?: string; locked?: boolean; note?: string }[] {
    return this.tabs.filter(x => !x.state.private && x.state.url && !x.state.url.startsWith('zelvo://error')).map(x => ({
      url: x.state.url, title: x.state.title, pinned: x.state.pinned, space: this.spaceOf(x), name: x.state.name, color: x.state.color, locked: x.state.locked, note: x.state.note,
      group: x.state.groupId ? JSON.stringify(this.groups.find(g => g.id === x.state.groupId) ?? {}) : '',
    }));
  }

  restoreSession(items: { url: string; title?: string; pinned?: boolean; group?: string; space?: string; name?: string; color?: string; locked?: boolean; note?: string }[], replace: boolean): void {
    const old = replace ? [...this.tabs] : [];
    const groupMap = new Map<string, string>();
    let first = -1;
    for (const it of items) {
      if (!/^(https?|file|zelvo):/.test(it.url)) continue;
      const id = first < 0 ? this.create(it.url, { active: false, force: true, space: it.space }) : this.create(it.url, { active: false, sleeping: true, title: it.title, space: it.space });
      if (first < 0) first = id;
      const tab = this.get(id)!;
      if (it.pinned) tab.state.pinned = true;
      if (it.name) tab.state.name = String(it.name).slice(0, 80);
      if (it.color) tab.state.color = String(it.color);
      if (it.locked) tab.state.locked = true;
      if (it.note) tab.state.note = String(it.note).slice(0, 120);
      if (it.group) {
        try {
          const g = JSON.parse(it.group) as TabGroup;
          if (g.id) {
            if (!groupMap.has(g.id)) {
              const ng: TabGroup = { id: crypto.randomUUID(), name: String(g.name ?? ''), color: GROUP_COLORS.includes(g.color) ? g.color : 'grey', collapsed: false };
              this.groups.push(ng);
              groupMap.set(g.id, ng.id);
            }
            tab.state.groupId = groupMap.get(g.id)!;
          }
        } catch {
          /* ignore */
        }
      }
    }
    if (first >= 0) this.activate(first);
    for (const tab of old) this.close(tab.id);
  }

  forgetClosed(): void {
    this.closedStack.length = 0;
  }

  count(): number {
    return this.tabs.length;
  }

  allContents(): WebContents[] {
    return this.tabs.map(x => this.alive(x)).filter((x): x is WebContents => !!x);
  }

  // ---- media (F1–F3) --------------------------------------------------------
  setMedia(id: number, p: { speed?: number; volume?: number }): void {
    const tab = this.get(id);
    const wc = this.alive(tab);
    if (!tab || !wc) return;
    if (p.speed !== undefined) tab.state.speed = Math.min(4, Math.max(0.1, p.speed));
    if (p.volume !== undefined) tab.state.volume = Math.min(3, Math.max(0, p.volume));
    applyMedia(wc, tab.state.speed, tab.state.volume);
    this.emit();
  }

  pip(id = this.activeId): void {
    const wc = this.alive(this.get(id));
    if (wc) togglePip(wc);
  }

  mediaMenu(id: number): Electron.MenuItemConstructorOptions[] {
    const tab = this.get(id);
    if (!tab) return [];
    const tr = this.lang === 'tr';
    const s = tab.state;
    const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
    const vols = [0, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3];
    return [
      { label: tr ? 'Küçük pencerede oynat' : 'Picture in picture', accelerator: 'Alt+P', click: () => this.pip(id) },
      { label: (tr ? 'Oynatma hızı' : 'Playback speed') + (s.speed !== 1 ? ` (${s.speed}×)` : ''), submenu: speeds.map(v => ({ label: v + '×', type: 'radio' as const, checked: s.speed === v, click: () => this.setMedia(id, { speed: v }) })) },
      { label: (tr ? 'Sekme sesi' : 'Tab volume') + (s.volume !== 1 ? ` (${Math.round(s.volume * 100)}%)` : ''), submenu: vols.map(v => ({
        label: Math.round(v * 100) + '%' + (v > 1 ? (tr ? '  yükseltme' : '  boost') : ''), type: 'radio' as const, checked: s.volume === v, click: () => this.setMedia(id, { volume: v }),
      })) },
    ];
  }

  // ---- task manager (G1) ---------------------------------------------------
  tasks(): { id: number; title: string; url: string; pid: number; memory: number; cpu: number; sleeping: boolean; private: boolean; audible: boolean }[] {
    const metrics = new Map(app.getAppMetrics().map(m => [m.pid, m]));
    return this.tabs.map(tab => {
      const wc = this.alive(tab);
      const pid = wc ? wc.getOSProcessId() : 0;
      const m = metrics.get(pid);
      return {
        id: tab.id, title: tab.state.title, url: tab.state.url, pid, sleeping: tab.state.sleeping, private: tab.state.private, audible: tab.state.audible,
        memory: m ? m.memory.workingSetSize * 1024 : 0, cpu: m ? m.cpu.percentCPUUsage : 0,
      };
    });
  }

  memoryOf(id: number): number {
    const wc = this.alive(this.get(id));
    if (!wc) return 0;
    const m = app.getAppMetrics().find(x => x.pid === wc.getOSProcessId());
    return m ? m.memory.workingSetSize * 1024 : 0;
  }

  private blockTimer: NodeJS.Timeout | null = null;
  countBlocked(webContentsId: number, host = ''): void {
    const tab = this.tabs.find(x => !x.state.sleeping && !x.view.webContents.isDestroyed() && x.view.webContents.id === webContentsId);
    if (!tab) return;
    tab.state.blocked++;
    const hosts = (tab.blockedHosts ??= new Map());
    if (host) hosts.set(host, (hosts.get(host) ?? 0) + 1);
    if (!this.blockTimer) this.blockTimer = setTimeout(() => { this.blockTimer = null; this.emit(); }, 400);
  }

  private emitTimer: NodeJS.Timeout | null = null;
  private emit(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.onChange();
    }, 16);
  }

  /** The window is gone: stop timers and close its pages. */
  destroy(): void {
    TabManager.all.delete(this);
    this.timers.forEach(clearInterval);
    settings.off('change', this.onSetting);
    if (this.emitTimer) clearTimeout(this.emitTimer);
    const hadPrivate = this.tabs.some(x => x.state.private);
    for (const tab of this.tabs) this.alive(tab)?.close();
    this.tabs = [];
    if (hadPrivate && !TabManager.anyPrivate()) this.clearPrivate();
  }

  // ---- context menu ---------------------------------------------------------

  /** A guest window opens every tab as a private one. */
  guest = false;

  /** Set while the right button is being used with the wheel, so releasing it opens no menu. */
  static skipMenuUntil = 0;

  private async contextMenu(tab: Tab, p: ContextMenuParams): Promise<void> {
    if (Date.now() < TabManager.skipMenuUntil) {
      TabManager.skipMenuUntil = 0;
      return;
    }
    const wc = tab.view.webContents;
    const tr = this.lang === 'tr';
    const items: Electron.MenuItemConstructorOptions[] = [];
    // O3: groups the user switched off in the settings.
    const off = new Set(settings.get<string>('menu.hidden').split(','));
    const site = p.linkURL && isResults(wc.getURL()) ? await siteAt(wc, p.x, p.y) : '';
    if (wc.isDestroyed()) return;
    if (site) {
      items.push(
        { label: tr ? `Yalnızca ${site} içinde ara` : `Search only ${site}`, click: () => this.onResultSite?.('only', site) },
        { label: tr ? `${site} sonuçlarını bir daha gösterme` : `Never show results from ${site}`, click: () => this.onResultSite?.('hide', site) },
        { label: tr ? `${site} sonuçlarını öne çıkar` : `Highlight results from ${site}`, type: 'checkbox', checked: splitList(settings.get('search.favorites')).includes(site), click: () => this.onResultSite?.('star', site) },
        { type: 'separator' },
      );
    }
    if (p.linkURL && !off.has('link')) {
      items.push(
        { label: tr ? 'Bağlantıyı yeni sekmede aç' : 'Open link in new tab', click: () => this.create(p.linkURL, { active: false, afterId: tab.id }) },
        { label: tr ? 'Bağlantıyı bölünmüş ekranda aç' : 'Open link in split view', click: () => { const id = this.create(p.linkURL, { active: false, afterId: tab.id }); this.splitWith(id); } },
        ...(/^https?:/.test(p.linkURL) ? [{ label: tr ? 'Bağlantıyı önizle (Alt+tık)' : 'Preview link (Alt+click)', click: () => this.onPeek?.(p.linkURL, tab.state.private, tab.part) }] : []),
        { label: tr ? 'Bağlantı adresini kopyala' : 'Copy link address', click: () => clipboard.writeText(p.linkURL) },
        ...(/^https?:/.test(p.linkURL) ? [{ label: tr ? 'Okuma listesine ekle' : 'Add to reading list', click: () => void readingList.add(p.linkURL, p.linkText) }] : []),
        { type: 'separator' },
      );
    }
    if (p.mediaType === 'image' && p.srcURL && !off.has('image')) {
      items.push(
        { label: tr ? 'Görseli yeni sekmede aç' : 'Open image in new tab', click: () => this.create(p.srcURL, { active: false, afterId: tab.id }) },
        { label: tr ? 'Görseli farklı kaydet…' : 'Save image as…', click: () => wc.downloadURL(p.srcURL) },
        { label: tr ? 'Görseli kopyala' : 'Copy image', click: () => wc.copyImageAt(p.x, p.y) },
        { label: tr ? 'Görsel adresini kopyala' : 'Copy image address', click: () => clipboard.writeText(p.srcURL) },
        { label: tr ? 'Döndür ve büyüt' : 'Rotate and zoom', click: () => void imageViewer(wc, p.srcURL) },
        { type: 'separator' },
      );
    }
    if (p.selectionText) {
      const q = p.selectionText.trim().slice(0, 200);
      const r = resolveInput(q);
      items.push(
        { label: tr ? 'Kopyala' : 'Copy', role: 'copy' },
        ...(/^https?:/.test(wc.getURL()) ? [{ label: tr ? 'Seçimin bağlantısını kopyala' : 'Copy link to selection', click: () => void clipboard.writeText(textLink(wc.getURL(), p.selectionText)) }] : []),
        ...(off.has('search') ? [] : [{ label: (tr ? 'Google\'da ara: "' : 'Search Google for "') + (q.length > 30 ? q.slice(0, 30) + '…' : q) + '"', click: () => this.create(r.kind === 'url' ? r.url : resolveInput(q, filtersFromSettings(settings.all())).url, { afterId: tab.id }) }]),
        ...(tab.state.private || !/^(https?|file):/.test(wc.getURL()) ? [] : [{ label: tr ? 'Vurgula (kalıcı)' : 'Highlight (saved)', click: () => void highlights.addSelection(wc) }]),
        ...(tab.state.private ? [] : [{ label: tr ? 'Notlara ekle' : 'Add to notes', click: () => notes.create(`> ${p.selectionText.trim().slice(0, 4000).replace(/\n/g, '\n> ')}\n\n${wc.getTitle()}\n${wc.getURL()}`) }]),
        ...(off.has('board') ? [] : [{ label: tr ? 'Araştırma panosuna ekle' : 'Add to research board', click: () => boards.addCard('', { text: p.selectionText.trim(), url: wc.getURL(), title: wc.getTitle() }) }]),
        { type: 'separator' },
      );
    }
    if (p.isEditable) {
      for (const sug of p.dictionarySuggestions.slice(0, 5)) items.push({ label: sug, click: () => wc.replaceMisspelling(sug) });
      if (p.dictionarySuggestions.length) items.push({ type: 'separator' });
      items.push(
        ...(/^https?:/.test(wc.getURL()) ? [{ label: tr ? 'Formu doldur' : 'Fill form', click: () => this.onAction?.('page.fillForm') }] : []),
        { label: tr ? 'Geri al' : 'Undo', role: 'undo' },
        { label: tr ? 'Kes' : 'Cut', role: 'cut' },
        { label: tr ? 'Kopyala' : 'Copy', role: 'copy' },
        { label: tr ? 'Yapıştır' : 'Paste', role: 'paste' },
        { label: tr ? 'Tümünü seç' : 'Select all', role: 'selectAll' },
        { type: 'separator' },
      );
    }
    if (!p.linkURL && !p.selectionText && !p.isEditable && p.mediaType !== 'image' && !off.has('nav')) {
      items.push(
        { label: tr ? 'Geri' : 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
        { label: tr ? 'İleri' : 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
        { label: tr ? 'Yenile' : 'Reload', click: () => wc.reload() },
        { type: 'separator' },
        ...(off.has('save') ? [] : [{ label: tr ? 'Farklı kaydet…' : 'Save as…', click: () => wc.downloadURL(wc.getURL()) },
        { label: tr ? 'Yazdır…' : 'Print…', click: () => wc.print() },
        { label: tr ? 'Sayfa kaynağını görüntüle' : 'View page source', click: () => this.create('view-source:' + wc.getURL(), { afterId: tab.id }) }]),
        { type: 'separator' },
      );
    }
    if (p.mediaType === 'video' || p.mediaType === 'audio') {
      // Only plain files; streamed (blob:/MSE) and DRM media is left alone.
      if (/^https?:/.test(p.srcURL)) items.push({ label: p.mediaType === 'video' ? (tr ? 'Videoyu indir' : 'Download video') : (tr ? 'Sesi indir' : 'Download audio'), click: () => wc.downloadURL(p.srcURL) });
      items.push(...this.mediaMenu(tab.id));
      if (p.mediaType === 'video') items.push({ label: tr ? 'Video araçları' : 'Video tools', submenu: ([
        ['video.faster', 'Hızlandır', 'Faster'], ['video.slower', 'Yavaşlat', 'Slower'], ['video.normal', 'Normal hız', 'Normal speed'], ['video.boost', 'Sesi yükselt (%150-%300)', 'Boost volume (150-300%)'], ['page.cinema', 'Sinema modu', 'Cinema mode'],
        ['video.shot', 'Ekran görüntüsü al', 'Take a screenshot'], ['video.prevFrame', 'Bir kare geri', 'Previous frame'], ['video.nextFrame', 'Bir kare ileri', 'Next frame'],
        ['video.a', 'Tekrar: başlangıç (A)', 'Repeat: start (A)'], ['video.b', 'Tekrar: bitiş (B) ve döngü', 'Repeat: end (B) and loop'], ['video.off', 'Tekrarı kapat', 'Stop repeating'],
      ] as const).map(([id, a, b]) => ({ label: tr ? a : b, click: () => this.onAction?.(id) })) });
      items.push({ type: 'separator' });
    }
    if (highlights.has(wc.getURL())) items.push({ label: tr ? 'Bu sayfadaki vurguları sil' : 'Remove highlights on this page', click: () => highlights.clear(wc) }, { type: 'separator' });
    if (!p.isEditable && /^https?:/.test(wc.getURL())) {
      items.push(
        ...(off.has('shot') ? [] : [{ label: tr ? 'Ekran görüntüsü' : 'Screenshot', submenu: [
          { label: tr ? 'Görünen alan' : 'Visible area', click: () => this.onAction?.('page.screenshot') },
          { label: tr ? 'Tüm sayfa' : 'Full page', accelerator: 'Ctrl+Shift+X', click: () => this.onAction?.('page.screenshotFull') },
        ] as Electron.MenuItemConstructorOptions[] }]),
        ...(off.has('page') ? [] : [{ label: tr ? 'Okuma modu' : 'Reader mode', accelerator: 'Alt+R', click: () => this.onAction?.('page.reader') },
        { label: tr ? 'Telefona gönder (QR kod)' : 'Send to phone (QR code)', click: () => this.onAction?.('page.qr') },
        ...(tab.state.private ? [] : [this.siteTextMenu(tab), { label: tr ? 'Bu sitede öğe gizle…' : 'Hide an element on this site…', click: () => this.onAction?.('page.hideElement') }, { label: tr ? 'Bu sayfayı takip et' : 'Watch this page', click: () => this.onAction?.('page.watch') }]),
        { label: tr ? 'Araştırma panosuna ekle' : 'Add to research board', click: () => boards.addCard('', { url: wc.getURL(), title: wc.getTitle() }) }]),
        ...(tab.state.private ? [] : [{ label: tr ? 'Bu site için CSS…' : 'CSS for this site…', click: () => this.openInActiveOrNew('zelvo://settings/?css=' + encodeURIComponent(new URL(wc.getURL()).hostname) + '#appearance') }]),
        { type: 'separator' },
      );
    }
    if (!p.isEditable && /^(https?|file):/.test(wc.getURL()) && !off.has('page')) {
      const site = sitePrefs.get(wc.getURL());
      const flip = (patch: { noJs?: boolean; noImages?: boolean }) => {
        sitePrefs.set(wc.getURL(), patch);
        wc.reload();
      };
      items.push({ label: tr ? 'Sayfa araçları' : 'Page tools', submenu: [
        ...([['page.autoScroll', 'Otomatik kaydır', 'Auto scroll'], ['page.unlock', 'Seçme ve kopyalamayı aç', 'Allow select and copy'], ['page.magnifier', 'Büyüteç', 'Magnifier'], ['page.cinema', 'Sinema modu', 'Cinema mode'],
          ['reading.add', 'Okuma listesine ekle', 'Add to reading list']] as const)
          .map(([id, a, b]) => ({ label: tr ? a : b, click: () => this.onAction?.(id) })),
        ...(/^https?:/.test(wc.getURL()) ? [
          { type: 'separator' as const },
          { label: tr ? 'Bu sitede JavaScript kapalı' : 'JavaScript off on this site', type: 'checkbox' as const, checked: !!site.noJs, click: () => flip({ noJs: !site.noJs }) },
          { label: tr ? 'Bu sitede resimler kapalı' : 'Images off on this site', type: 'checkbox' as const, checked: !!site.noImages, click: () => flip({ noImages: !site.noImages }) },
        ] : []),
      ] });
    }
    if (settings.get<boolean>('advanced.devtools')) {
      items.push({ label: tr ? 'İncele' : 'Inspect', click: () => wc.inspectElement(p.x, p.y) });
    }
    if (!p.isEditable && /^(https?|file):/.test(wc.getURL())) items.push(
      { label: tr ? 'Tabloda ara, sırala, süz' : 'Search, sort and filter table', click: () => this.onTable?.(wc, { x: p.x, y: p.y }, false) },
      { label: tr ? 'Tabloyu Excel/CSV olarak kaydet…' : 'Save table as Excel/CSV…', click: () => this.onTable?.(wc, { x: p.x, y: p.y }, true) },
    );
    if (p.linkURL && /^https?:/.test(p.linkURL)) {
      items.push({ label: tr ? 'Bağlantıyı sistem tarayıcısında aç' : 'Open link in system browser', click: () => shell.openExternal(p.linkURL) });
    }
    Menu.buildFromTemplate(items).popup({ window: this.win });
  }
}

export const PRELOAD_INTERNAL = (appPath: string) => path.join(appPath, 'dist', 'preload', 'internal.js');
