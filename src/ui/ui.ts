import { icon } from '../shared/icons';
import { t, type StringKey } from '../shared/i18n';
import { applyBackground, applyTheme } from '../shared/background';
import type { Lang, SettingsValues } from '../shared/settings';
import type { Bookmark, Suggestion, TabsSnapshot, TabState, UpdateStatus } from '../shared/types';

interface UIBridge {
  invoke<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
  on(channel: string, cb: (...args: any[]) => void): void;
}
const api = (window as unknown as { zelvoUI: UIBridge }).zelvoUI;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tabsEl = $('tabs');
const address = $<HTMLInputElement>('address');
const sugEl = $('suggestions');
const freezeShot = $<HTMLImageElement>('freeze-shot');

let settings: SettingsValues = {};
let snap: TabsSnapshot = { tabs: [], activeId: -1 };
let lang: Lang = 'tr';
let editing = false;

const L = (k: StringKey) => t(lang, k);

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// ---------------------------------------------------------------- static icons & i18n
function paintStatic(): void {
  $('newtab').innerHTML = icon('plus');
  $('btn-back').innerHTML = icon('back', 18);
  $('btn-forward').innerHTML = icon('forward', 18);
  $('btn-home').innerHTML = icon('home', 18);
  $('btn-star').innerHTML = icon('star');
  $('btn-downloads').insertAdjacentHTML('afterbegin', icon('download', 18));
  $('btn-menu').innerHTML = icon('menu', 18);
  $('find-prev').innerHTML = icon('up');
  $('find-next').innerHTML = icon('down');
  $('find-close').innerHTML = icon('close');
}

function applyI18n(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach(el => (el.title = L(el.dataset.i18nTitle as StringKey)));
  address.placeholder = L('addressPlaceholder');
  $<HTMLInputElement>('find-input').placeholder = L('findInPage').replace('…', '');
}

// ---------------------------------------------------------------- settings
function applySettings(s: SettingsValues): void {
  settings = s;
  lang = (s['general.language'] as Lang) || 'tr';
  applyTheme(s);
  document.body.classList.toggle('bg-ui', s['background.enabled'] === true && s['background.behindUI'] === true);
  document.body.classList.toggle('no-bmbar', s['appearance.showBookmarksBar'] === false);
  document.body.classList.toggle('close-hover', s['tabs.closeButtonOnHover'] === true);
  document.documentElement.style.setProperty('--tab-min', `${s['tabs.minWidth']}px`);
  document.documentElement.style.setProperty('--tab-max', `${s['tabs.maxWidth']}px`);
  $('btn-home').hidden = s['general.showHomeButton'] === false;
  applyBackground($('bg'), s);
  applyI18n();
  renderTabs();
  sendBounds();
}

// ---------------------------------------------------------------- tabs
function activeTab(): TabState | undefined {
  return snap.tabs.find(x => x.id === snap.activeId);
}

function favHtml(tab: TabState): string {
  if (tab.loading) return '<div class="spinner"></div>';
  if (settings['tabs.showFavicons'] !== false && tab.favicon && /^(https?|data|zelvo):/.test(tab.favicon)) {
    return `<img src="${esc(tab.favicon)}" alt="" />`;
  }
  return icon(tab.url.startsWith('zelvo://') ? 'star' : 'globe');
}

function renderTabs(): void {
  const existing = new Map<number, HTMLElement>();
  tabsEl.querySelectorAll<HTMLElement>('.tab').forEach(el => existing.set(Number(el.dataset.id), el));
  const frag: HTMLElement[] = [];
  for (const tab of snap.tabs) {
    let el = existing.get(tab.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'tab';
      el.dataset.id = String(tab.id);
      el.draggable = true;
      el.setAttribute('role', 'tab');
      el.innerHTML = `<span class="fav"></span><span class="title"></span><button class="audio" hidden></button><button class="close" title="${esc(L('closeTab'))}">${icon('close', 14)}</button>`;
    }
    existing.delete(tab.id);
    el.classList.toggle('active', tab.id === snap.activeId);
    el.classList.toggle('pinned', tab.pinned);
    el.setAttribute('aria-selected', String(tab.id === snap.activeId));
    const title = tab.title || tab.url || L('newTab');
    el.title = title;
    const fav = el.querySelector('.fav')!;
    const favKey = `${tab.loading}|${tab.favicon}|${tab.url.startsWith('zelvo://')}`;
    if (fav.getAttribute('data-k') !== favKey) {
      fav.innerHTML = favHtml(tab);
      fav.setAttribute('data-k', favKey);
    }
    el.querySelector('.title')!.textContent = title;
    const audio = el.querySelector<HTMLButtonElement>('.audio')!;
    audio.hidden = !(tab.audible || tab.muted);
    audio.innerHTML = icon(tab.muted ? 'mute' : 'volume', 14);
    frag.push(el);
  }
  existing.forEach(el => el.remove());
  frag.forEach((el, i) => {
    if (tabsEl.children[i] !== el) tabsEl.insertBefore(el, tabsEl.children[i] ?? null);
  });
  renderToolbar();
}

tabsEl.addEventListener('mousedown', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  if (!el) return;
  const id = Number(el.dataset.id);
  if (e.button === 1) {
    e.preventDefault();
    api.invoke('tabs.close', id);
  } else if (e.button === 0 && !(e.target as HTMLElement).closest('button')) {
    api.invoke('tabs.activate', id);
  }
});
tabsEl.addEventListener('click', e => {
  const target = e.target as HTMLElement;
  const el = target.closest<HTMLElement>('.tab');
  if (!el) return;
  const id = Number(el.dataset.id);
  if (target.closest('.close')) api.invoke('tabs.close', id);
  else if (target.closest('.audio')) api.invoke('tabs.mute', id);
});
tabsEl.addEventListener('dblclick', e => {
  if (!(e.target as HTMLElement).closest('.tab')) api.invoke('action', 'tab.new');
});
tabsEl.addEventListener('contextmenu', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  if (el) api.invoke('tabs.menu', Number(el.dataset.id));
});
$('tabstrip').addEventListener('dblclick', e => {
  if ((e.target as HTMLElement).id === 'tabs') api.invoke('action', 'tab.new');
});

// drag to reorder
let dragId = -1;
tabsEl.addEventListener('dragstart', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  if (!el) return;
  dragId = Number(el.dataset.id);
  el.classList.add('dragging');
  e.dataTransfer?.setData('text/plain', String(dragId));
});
tabsEl.addEventListener('dragover', e => {
  if (dragId < 0) return;
  e.preventDefault();
  const over = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  const dragged = tabsEl.querySelector<HTMLElement>(`.tab[data-id="${dragId}"]`);
  if (!over || !dragged || over === dragged) return;
  const r = over.getBoundingClientRect();
  const after = e.clientX > r.left + r.width / 2;
  tabsEl.insertBefore(dragged, after ? over.nextSibling : over);
});
tabsEl.addEventListener('dragend', () => {
  const dragged = tabsEl.querySelector<HTMLElement>(`.tab[data-id="${dragId}"]`);
  dragged?.classList.remove('dragging');
  if (dragged) {
    const idx = [...tabsEl.children].indexOf(dragged);
    api.invoke('tabs.move', dragId, idx);
  }
  dragId = -1;
});

// ---------------------------------------------------------------- toolbar
let bookmarked = false;

async function renderToolbar(): Promise<void> {
  const tab = activeTab();
  $<HTMLButtonElement>('btn-back').disabled = !tab?.canGoBack;
  $<HTMLButtonElement>('btn-forward').disabled = !tab?.canGoForward;
  $('btn-reload').innerHTML = icon(tab?.loading ? 'stop' : 'reload', 18);
  $('btn-reload').title = L(tab?.loading ? 'stop' : 'reload');
  const url = tab?.url ?? '';
  if (!editing) address.value = url.startsWith('zelvo://newtab') ? '' : url;
  const site = $('site-icon');
  const secure = url.startsWith('https://');
  site.className = secure ? 'secure' : '';
  site.innerHTML = icon(secure ? 'lock' : url.startsWith('zelvo://') ? 'star' : url ? 'info' : 'search', 15);
  const zb = $('zoom-badge');
  zb.hidden = !tab || Math.abs(tab.zoom - 1) < 0.001;
  if (tab) zb.textContent = Math.round(tab.zoom * 100) + '%';
  const star = $('btn-star');
  star.hidden = !url || url.startsWith('zelvo://');
  bookmarked = url ? await api.invoke<boolean>('bookmarks.isBookmarked', url) : false;
  star.classList.toggle('on', bookmarked);
  star.title = L(bookmarked ? 'removeBookmark' : 'bookmarkThis');
  $('crashed').hidden = !tab?.crashed;
  document.title = tab?.title ? `${tab.title} — Zelvo` : 'Zelvo';
}

$('newtab').addEventListener('click', () => api.invoke('action', 'tab.new'));
$('btn-back').addEventListener('click', () => api.invoke('nav.back'));
$('btn-forward').addEventListener('click', () => api.invoke('nav.forward'));
$('btn-reload').addEventListener('click', () => api.invoke(activeTab()?.loading ? 'nav.stop' : 'nav.reload'));
$('btn-home').addEventListener('click', () => api.invoke('action', 'nav.home'));
$('btn-star').addEventListener('click', () => api.invoke('action', 'bookmark.toggle').then(renderToolbar));
$('btn-downloads').addEventListener('click', () => api.invoke('action', 'open.downloads'));
$('btn-menu').addEventListener('click', () => {
  const r = $('btn-menu').getBoundingClientRect();
  api.invoke('menu.main', r.right - 260, r.bottom + 4);
});
$('btn-update').addEventListener('click', () => api.invoke('action', 'update.install'));

// ---------------------------------------------------------------- address bar + suggestions
let sugs: Suggestion[] = [];
let sel = -1;
let frozen = false;
let sugSeq = 0;

async function freeze(): Promise<void> {
  if (frozen) return;
  frozen = true;
  const shot = await api.invoke<string>('layout.freeze');
  if (!frozen) return; // closed meanwhile
  if (shot) {
    freezeShot.src = shot;
    freezeShot.classList.add('on');
  }
}

function unfreeze(): void {
  if (!frozen) return;
  frozen = false;
  freezeShot.classList.remove('on');
  freezeShot.removeAttribute('src');
  api.invoke('layout.unfreeze');
}

function hideSuggestions(): void {
  sugEl.hidden = true;
  sugs = [];
  sel = -1;
  unfreeze();
}

function renderSuggestions(): void {
  if (!sugs.length) return hideSuggestions();
  const r = $('omnibox').getBoundingClientRect();
  sugEl.style.left = r.left + 'px';
  sugEl.style.top = r.bottom + 6 + 'px';
  sugEl.style.width = r.width + 'px';
  const iconFor: Record<Suggestion['type'], string> = { search: 'search', url: 'globe', history: 'clock', bookmark: 'star' };
  sugEl.innerHTML = sugs.map((s, i) => {
    const title = s.type === 'search' ? `${esc(s.title)} <span style="color:var(--muted)">— ${esc(L('searchGoogle'))}</span>` : esc(s.title);
    const url = s.type === 'search' ? '' : esc(s.url);
    return `<div class="sug${i === sel ? ' sel' : ''}" data-i="${i}">${icon(iconFor[s.type])}<span class="t">${title}</span><span class="u">${url}</span></div>`;
  }).join('');
  sugEl.hidden = false;
  freeze();
}

address.addEventListener('focus', () => {
  editing = true;
  requestAnimationFrame(() => address.select());
});
address.addEventListener('blur', () => {
  editing = false;
  setTimeout(() => {
    if (document.activeElement !== address) {
      hideSuggestions();
      renderToolbar();
    }
  }, 120);
});
address.addEventListener('input', async () => {
  const q = address.value;
  const seq = ++sugSeq;
  const res = q.trim() ? await api.invoke<Suggestion[]>('suggest', q) : [];
  if (seq !== sugSeq) return;
  sugs = res;
  sel = -1;
  renderSuggestions();
});
address.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!sugs.length) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') sel = sel + 1 >= sugs.length ? -1 : sel + 1;
    else sel = sel - 1 < -1 ? sugs.length - 1 : sel - 1;
    renderSuggestions();
    if (sel >= 0) address.value = sugs[sel].type === 'search' ? sugs[sel].title : sugs[sel].url;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = sel >= 0 ? sugs[sel] : null;
    const value = chosen ? chosen.url : address.value;
    hideSuggestions();
    editing = false;
    address.blur();
    if (e.altKey || e.ctrlKey) api.invoke('nav.goNewTab', value);
    else api.invoke('nav.go', value);
  } else if (e.key === 'Escape') {
    hideSuggestions();
    editing = false;
    renderToolbar();
    address.select();
  }
});
sugEl.addEventListener('mousedown', e => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.sug');
  if (!row) return;
  e.preventDefault();
  const s = sugs[Number(row.dataset.i)];
  hideSuggestions();
  editing = false;
  address.blur();
  api.invoke('nav.go', s.url);
});

// ---------------------------------------------------------------- bookmarks bar
async function renderBookmarksBar(): Promise<void> {
  const list = await api.invoke<Bookmark[]>('bookmarks.bar');
  const bar = $('bookmarksbar');
  bar.innerHTML = list.map(b => {
    let host = '';
    try { host = new URL(b.url).hostname; } catch { /* ignore */ }
    const img = host ? `<img src="https://${esc(host)}/favicon.ico" alt="" />` : '';
    return `<button class="bm" data-url="${esc(b.url)}" title="${esc(b.title)}\n${esc(b.url)}">${img}<span>${esc(b.title)}</span></button>`;
  }).join('');
  bar.querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove()));
  sendBounds();
}
$('bookmarksbar').addEventListener('mouseup', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.bm');
  if (!b || (e.button !== 0 && e.button !== 1)) return;
  api.invoke('bookmarks.open', b.dataset.url, e.button === 1 || e.ctrlKey);
});

// ---------------------------------------------------------------- find bar
const findBar = $('findbar');
const findInput = $<HTMLInputElement>('find-input');
function openFind(): void {
  findBar.hidden = false;
  findInput.focus();
  findInput.select();
  if (findInput.value) api.invoke('find', findInput.value, true, false);
}
function closeFind(): void {
  findBar.hidden = true;
  $('find-count').textContent = '';
  api.invoke('find.stop');
}
findInput.addEventListener('input', () => api.invoke('find', findInput.value, true, false));
findInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') api.invoke('find', findInput.value, !e.shiftKey, true);
  if (e.key === 'Escape') closeFind();
});
$('find-next').addEventListener('click', () => api.invoke('find', findInput.value, true, true));
$('find-prev').addEventListener('click', () => api.invoke('find', findInput.value, false, true));
$('find-close').addEventListener('click', closeFind);

// ---------------------------------------------------------------- layout
let lastBounds = '';
function sendBounds(): void {
  const r = $('content').getBoundingClientRect();
  const key = `${r.x},${r.y},${r.width},${r.height}`;
  if (key === lastBounds) return;
  lastBounds = key;
  api.invoke('layout.bounds', { x: r.x, y: r.y, width: r.width, height: r.height });
}
new ResizeObserver(sendBounds).observe($('content'));
window.addEventListener('resize', sendBounds);

// ---------------------------------------------------------------- events from main
api.on('ui:tabs', (s: TabsSnapshot) => {
  snap = s;
  renderTabs();
});
api.on('ui:event', (name: string, payload: unknown) => {
  if (name === 'settings') applySettings(payload as SettingsValues);
});
api.on('ui:bookmarks', () => {
  renderBookmarksBar();
  renderToolbar();
});
api.on('ui:focus-address', () => {
  address.focus();
  address.select();
});
api.on('ui:find', openFind);
api.on('ui:find-result', (r: { active: number; total: number }) => {
  $('find-count').textContent = r.total ? `${r.active}/${r.total}` : L('noResults');
});
api.on('ui:fullscreen', (on: boolean) => document.body.classList.toggle('html-fullscreen', on));
api.on('ui:downloads', (n: number) => ($('dl-badge').hidden = n === 0));
api.on('ui:download-started', () => {
  if (settings['downloads.showPanel'] === false) return;
  const b = $('btn-downloads');
  b.classList.remove('pulse');
  void b.offsetWidth;
  b.classList.add('pulse');
});
api.on('ui:update', (s: UpdateStatus) => showUpdate(s));

function showUpdate(s: UpdateStatus): void {
  const b = $('btn-update');
  b.hidden = s.state !== 'downloaded';
  b.textContent = L('updateReady');
}

window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !findBar.hidden) closeFind();
});

// ---------------------------------------------------------------- boot
(async () => {
  paintStatic();
  const init = await api.invoke<{ settings: SettingsValues; tabs: TabsSnapshot; update: UpdateStatus; downloads: number }>('ready');
  snap = init.tabs;
  applySettings(init.settings);
  showUpdate(init.update);
  $('dl-badge').hidden = init.downloads === 0;
  renderBookmarksBar();
  sendBounds();
})();
