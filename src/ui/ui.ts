import { icon } from '../shared/icons';
import { t, type StringKey } from '../shared/i18n';
import { applyBackground, applyTheme } from '../shared/background';
import { safeCss } from '../shared/looks';
import type { Lang, SettingsValues } from '../shared/settings';
import { wordsOf } from '../shared/searchwords';
import { SEARCH_CHOICES, isResults, parseCustomModes, siteOfSearch } from '../shared/search';
import type { Bookmark, Suggestion, TabGroup, TabsSnapshot, TabState, UpdateStatus } from '../shared/types';
import { setupOverlays } from './overlays';
import { play, type Sound } from './sounds';

interface UIBridge {
  invoke<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
  on(channel: string, cb: (...args: any[]) => void): void;
}
const api = (window as unknown as { zelvoUI: UIBridge }).zelvoUI;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tabsEl = $('tabs');
const address = $<HTMLInputElement>('address');
const sugEl = $('suggestions');
const freezeShot = $('freeze-shot');

let settings: SettingsValues = {};
let snap: TabsSnapshot = { tabs: [], activeId: -1, groups: [], split: null, space: '', isolated: false, media: false };
const inSplit = (id: number) => !!snap.split && (snap.split.a === id || snap.split.b === id || snap.split.more.includes(id));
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
  $('btn-filter').innerHTML = icon('filter');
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
  document.body.classList.toggle('close-left', s['appearance.closeButton'] === 'left');
  document.body.classList.toggle('autohide', s['appearance.autoHideToolbar'] === true);
  document.documentElement.style.setProperty('--tab-min', `${s['tabs.minWidth']}px`);
  document.documentElement.style.setProperty('--tab-max', `${s['tabs.maxWidth']}px`);
  $('btn-home').hidden = s['general.showHomeButton'] === false;
  applyTabLayout(s);
  applyLooks(s);
  document.documentElement.dataset.tabshape = String(s['appearance.tabShape'] || 'rounded');
  document.body.classList.toggle('glass', !!s['appearance.glass'] && s['appearance.glass'] !== 'off');
  applyToolbarOrder(String(s['appearance.toolbarOrder'] || ''));
  applyBackground($('bg'), s);
  const mode = String(s['search.mode'] || 'none');
  const fl = $('btn-filter');
  const active = mode !== 'none' || (s['search.time'] && s['search.time'] !== 'any') || (s['search.filetype'] && s['search.filetype'] !== 'any')
    || ['search.lang', 'search.country'].some(k => s[k] && s[k] !== 'any') || !!(s['search.dateFrom'] || s['search.dateTo']);
  fl.classList.toggle('on', !!active);
  const names: Record<string, [string, string]> = mode.startsWith('c:') ? { [mode]: [mode.slice(2), mode.slice(2)] } : { none: ['Genel', 'General'], lesson: ['Okul', 'School'], work: ['İş', 'Work'], code: ['Kod', 'Code'], shopping: ['Alışveriş', 'Shopping'], academic: ['Akademik', 'Academic'] };
  $('filter-label').textContent = mode !== 'none' ? names[mode]?.[lang === 'tr' ? 0 : 1] ?? '' : '';
  fl.title = lang === 'tr' ? 'Arama filtreleri' : 'Search filters';
  for (const [id, , , names] of EXTRA_ITEMS) document.querySelector<HTMLElement>(`[data-item="${id}"]`)!.title = names.split('|')[lang === 'tr' ? 0 : 1];
  applyI18n();
  renderTabs();
  sendBounds();
  window.dispatchEvent(new CustomEvent('zelvo-settings', { detail: s }));
}

// ---------------------------------------------------------------- detailed looks (K10-K15)
const ownCss = document.createElement('style');
document.head.appendChild(ownCss);
function applyLooks(s: SettingsValues): void {
  const r = document.documentElement;
  const compact = s['appearance.compact'] === true;
  r.style.setProperty('--strip-h', `${(Number(s['appearance.tabHeight']) || 40) - (compact ? 6 : 0)}px`);
  r.style.setProperty('--tab-gap', `${Number(s['appearance.tabGap'] ?? 2)}px`);
  const width = Number(s['appearance.omniboxWidth']) || 100;
  r.style.setProperty('--omni', String(width / 100));
  r.dataset.omni = width >= 100 ? 'full' : 'part';
  r.dataset.tabfx = String(s['appearance.tabEffect'] || 'none');
  r.dataset.tabanim = String(s['appearance.tabAnim'] || 'none');
  // The title bar's buttons sit in the toolbar with vertical tabs, so there it stays at the top.
  const bottom = s['appearance.toolbarPos'] === 'bottom' && s['tabs.layout'] !== 'vertical';
  document.body.classList.toggle('bar-bottom', bottom);
  const bar = $('toolbar');
  if (bottom && bar.parentElement !== $('chrome-bottom')) $('chrome-bottom').appendChild(bar);
  if (!bottom && bar.parentElement !== $('chrome')) $('tabstrip').after(bar);
  const css = s['appearance.customCssOn'] === true ? safeCss(String(s['appearance.customCss'] || '')) : '';
  if (ownCss.textContent !== css) ownCss.textContent = css;
}

function sound(name: Sound): void {
  if (settings['appearance.sounds']) play(name, String(settings['appearance.soundPack'] || 'soft'), Number(settings['appearance.soundVolume'] ?? 50));
}
document.addEventListener('pointerdown', e => {
  if (settings['appearance.soundClick'] === true && (e.target as HTMLElement).closest('button, .tab, .group-chip')) sound('click');
}, true);

// K9: extra toolbar buttons; they wait in the tray until dragged to the toolbar.
const EXTRA_ITEMS: [string, string, string, string][] = [
  ['private', 'incognito', 'tab.newPrivate', 'Gizli sekme|New private tab'], ['shot', 'camera', 'page.screenshot', 'Ekran görüntüsü|Screenshot'],
  ['notes', 'note', 'open.notes', 'Notlar|Notes'], ['history', 'clock', 'open.history', 'Geçmiş|History'],
  ['reader', 'file', 'page.reader', 'Okuma modu|Reader mode'], ['settings', 'palette', 'open.settings', 'Ayarlar|Settings'],
];
for (const [id, ic, act] of EXTRA_ITEMS) {
  const b = document.createElement('button');
  b.className = 'icon-btn off';
  b.dataset.item = id;
  b.innerHTML = icon(ic, 18);
  b.addEventListener('click', () => !document.body.classList.contains('customizing') && api.invoke('action', act));
  $('extra-items').before(b);
}

// ---------------------------------------------------------------- tab layout (A1) & toolbar order (B6)
function applyTabLayout(s: SettingsValues): void {
  const vertical = s['tabs.layout'] === 'vertical';
  document.body.classList.toggle('vertical', vertical);
  // D3: the address turns into dots and the bookmarks bar goes away.
  document.body.classList.toggle('sharing', s['privacy.shareMode'] === true);
  document.documentElement.style.setProperty('--vt-w', `${s['tabs.verticalWidth'] ?? 240}px`);
  if (vertical && tabsEl.parentElement !== $('vtabs')) $('vtabs').append(tabsEl, $('newtab'));
  if (!vertical && tabsEl.parentElement !== $('tabstrip')) {
    $('tabstrip').insertBefore(tabsEl, $('tabstrip').firstChild);
    $('tabstrip').insertBefore($('newtab'), tabsEl.nextSibling);
  }
}

const TOOLBAR_FIXED = ['omnibox', 'menu'];
function applyToolbarOrder(order: string): void {
  const bar = $('toolbar');
  const items = new Map<string, HTMLElement>();
  bar.querySelectorAll<HTMLElement>('[data-item]').forEach(el => items.set(el.dataset.item!, el));
  $('tray-items').querySelectorAll<HTMLElement>('[data-item]').forEach(el => items.set(el.dataset.item!, el));
  const wanted = order.split(',').map(x => x.trim()).filter(x => items.has(x));
  for (const f of TOOLBAR_FIXED) if (!wanted.includes(f)) wanted.push(f);
  for (const name of wanted) {
    const el = items.get(name)!;
    el.classList.remove('off');
    bar.appendChild(el);
  }
  for (const [name, el] of items) {
    if (wanted.includes(name)) continue;
    el.classList.add('off');
    if (document.body.classList.contains('customizing')) $('tray-items').appendChild(el);
    else bar.appendChild(el);
  }
}

function currentToolbarOrder(): string {
  return [...$('toolbar').querySelectorAll<HTMLElement>('[data-item]')].filter(el => !el.classList.contains('off')).map(el => el.dataset.item).join(',');
}

let dragItem: HTMLElement | null = null;
function startCustomize(): void {
  document.body.classList.add('customizing');
  $('customize-tray').hidden = false;
  $('customize-done').textContent = L('done');
  $('customize-tray').querySelector('.tray-title')!.textContent = L('hidden');
  freeze();
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) {
    el.draggable = true;
    if (el.classList.contains('off')) $('tray-items').appendChild(el);
  }
}
function endCustomize(): void {
  document.body.classList.remove('customizing');
  $('customize-tray').hidden = true;
  for (const el of document.querySelectorAll<HTMLElement>('[data-item]')) el.draggable = false;
  api.invoke('settings.set', 'appearance.toolbarOrder', currentToolbarOrder());
  for (const el of [...$('tray-items').children] as HTMLElement[]) $('toolbar').appendChild(el);
  unfreeze();
}
document.addEventListener('dragstart', e => {
  if (!document.body.classList.contains('customizing')) return;
  dragItem = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
});
for (const zone of ['toolbar', 'tray-items']) {
  $(zone).addEventListener('dragover', e => {
    if (!dragItem) return;
    e.preventDefault();
    const isTray = zone === 'tray-items';
    if (isTray && TOOLBAR_FIXED.includes(dragItem.dataset.item!)) return;
    const over = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    dragItem.classList.toggle('off', isTray);
    if (over && over !== dragItem && over.parentElement === $(zone)) {
      const r = over.getBoundingClientRect();
      $(zone).insertBefore(dragItem, e.clientX > r.left + r.width / 2 ? over.nextSibling : over);
    } else if (!over) $(zone).appendChild(dragItem);
  });
}
document.addEventListener('dragend', () => (dragItem = null));
$('customize-done').addEventListener('click', endCustomize);
api.on('ui:customize', startCustomize);
$('toolbar').addEventListener('contextmenu', e => {
  if ((e.target as HTMLElement).closest('#omnibox')) return;
  e.preventDefault();
  api.invoke('toolbar.menu');
});

// ---------------------------------------------------------------- tabs
function activeTab(): TabState | undefined {
  return snap.tabs.find(x => x.id === snap.activeId);
}

function favHtml(tab: TabState): string {
  if (tab.loading) return '<div class="spinner"></div>';
  if (tab.private && (!tab.favicon || tab.url.startsWith('zelvo://'))) return icon('incognito', 16);
  if (settings['tabs.showFavicons'] !== false && tab.favicon && /^(https?|data|zelvo):/.test(tab.favicon)) {
    return `<img src="${esc(tab.favicon)}" alt="" />`;
  }
  return icon(tab.url.startsWith('zelvo://') ? 'star' : 'globe');
}

function tabEl(tab: TabState, existing: Map<string, HTMLElement>): HTMLElement {
  let el = existing.get('t' + tab.id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'tab';
    el.dataset.id = String(tab.id);
    el.dataset.key = 't' + tab.id;
    el.draggable = true;
    el.setAttribute('role', 'tab');
    let hover: ReturnType<typeof setTimeout> | undefined;
    const endHover = () => {
      clearTimeout(hover);
      api.invoke('tabs.previewHide');
    };
    el.addEventListener('mouseleave', endHover);
    el.addEventListener('mousedown', endHover);
    el.addEventListener('mouseenter', async () => {
      if (settings['tabs.preview'] !== false) {
        hover = setTimeout(() => {
          const r = el!.getBoundingClientRect();
          const side = document.body.classList.contains('vertical');
          api.invoke('tabs.preview', Number(el!.dataset.id), side ? r.right + 6 : r.left, side ? r.top : r.bottom + 4);
        }, 450);
      }
      if (settings['tabs.showMemory'] === false) return;
      const id = Number(el!.dataset.id);
      const bytes = await api.invoke<number>('tabs.memory', id);
      if (!bytes || !el!.matches(':hover')) return;
      const base = el!.title.split('\n').filter(l => !/ MB /.test(l)).join('\n');
      el!.title = `${base}\n${Math.round(bytes / 1048576)} MB ${lang === 'tr' ? 'bellek' : 'memory'}`;
    });
    el.innerHTML = `<span class="fav"></span><span class="title"></span><button class="audio" hidden></button><button class="close" title="${esc(L('closeTab'))}">${icon('close', 14)}</button>`;
  }
  existing.delete('t' + tab.id);
  const group = snap.groups.find(g => g.id === tab.groupId);

  el.classList.toggle('active', tab.id === snap.activeId);
  el.classList.toggle('pinned', tab.pinned);
  el.classList.toggle('private', tab.private);
  el.classList.toggle('sleeping', tab.sleeping);
  el.classList.toggle('in-split', inSplit(tab.id));
  // S1: in the vertical list a tab sits under the tab that opened it.
  el.style.setProperty('--depth', String(treeDepth(tab)));
  el.classList.toggle('grouped', !!group);
  el.classList.toggle('collapsed', !!group?.collapsed && tab.id !== snap.activeId);
  el.style.setProperty('--gc', group ? `var(--g-${group.color})` : 'transparent');
  el.setAttribute('aria-selected', String(tab.id === snap.activeId));
  el.tabIndex = tab.id === snap.activeId ? 0 : -1; // one stop for Tab; the arrow keys go through the rest
  const title = tab.name || tab.title || tab.url || L('newTab');
  el.classList.toggle('locked', !!tab.locked);
  el.classList.toggle('colored', !!tab.color);
  el.style.setProperty('--tc', tab.color ?? 'transparent');
  el.title = (tab.sleeping ? `${title}\n(${lang === 'tr' ? 'uyuyor' : 'sleeping'})` : title) + (tab.note ? `\n📝 ${tab.note}` : '');
  const fav = el.querySelector('.fav')!;
  const favKey = `${tab.private}|${tab.loading}|${tab.favicon}|${tab.url.startsWith('zelvo://')}`;
  if (fav.getAttribute('data-k') !== favKey) {
    fav.innerHTML = favHtml(tab);
    fav.setAttribute('data-k', favKey);
  }
  const label = el.querySelector('.title')!;
  if (!label.querySelector('input')) label.textContent = (tab.locked ? '🔒 ' : '') + (tab.note ? '📝 ' : '') + title;
  const audio = el.querySelector<HTMLButtonElement>('.audio')!;
  audio.hidden = !(tab.audible || tab.muted);
  audio.innerHTML = icon(tab.muted ? 'mute' : 'volume', 14);
  return el;
}

function chipEl(g: TabGroup, count: number, existing: Map<string, HTMLElement>): HTMLElement {
  let el = existing.get('g' + g.id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'group-chip';
    el.tabIndex = -1;
    el.setAttribute('role', 'button');
    el.dataset.gid = g.id;
    el.dataset.key = 'g' + g.id;
  }
  existing.delete('g' + g.id);
  el.style.setProperty('--gc', `var(--g-${g.color})`);
  el.classList.toggle('collapsed', g.collapsed);
  el.setAttribute('aria-expanded', String(!g.collapsed));
  const showName = settings['tabs.showGroupNames'] !== false;
  if (!el.querySelector('input')) {
    el.innerHTML = `<span class="dot"></span>${showName && g.name ? `<span class="gname">${esc(g.name)}</span>` : ''}${g.collapsed ? `<span class="gcount">${count}</span>` : ''}`;
  }
  el.title = (g.name || L('groupName')) + (g.collapsed ? ` (${count})` : '');
  return el;
}

let seenTabs: Set<number> | null = null;
let seenSpace = '';
/** K13, K14: only tabs opened or closed while looking count, not a change of workspace. */
function noticeTabs(): Set<number> {
  const ids = new Set(snap.tabs.map(x => x.id));
  const born = new Set<number>();
  if (seenTabs && seenSpace === snap.space) {
    for (const id of ids) if (!seenTabs.has(id)) born.add(id);
    const gone = [...seenTabs].some(id => !ids.has(id));
    if (settings['appearance.soundTabs'] !== false) {
      if (born.size) sound('open');
      else if (gone) sound('close');
    }
  }
  if (ids.size) seenTabs = ids;
  seenSpace = snap.space;
  return born;
}

/** G4: plain HTTP pages, except this computer and the local network. */
const insecureOff = new Set<string>();
function renderInsecure(): void {
  const url = activeTab()?.url ?? '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    /* not a web address */
  }
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(host) || host.endsWith('.local');
  const show = url.startsWith('http:') && !local && settings['privacy.insecureBar'] !== false && !insecureOff.has(host);
  const bar = $('insecure');
  if (bar.hidden === !show && bar.dataset.host === host) return;
  bar.hidden = !show;
  bar.dataset.host = host;
  $('insecure-text').textContent = L('insecureText');
  $('insecure-https').textContent = L('tryHttps');
  $('insecure-close').innerHTML = icon('close', 12);
}
$('insecure-https').addEventListener('click', () => {
  const url = activeTab()?.url ?? '';
  if (url.startsWith('http:')) api.invoke('nav.go', 'https:' + url.slice(5));
});
$('insecure-close').addEventListener('click', () => {
  insecureOff.add($('insecure').dataset.host ?? '');
  renderInsecure();
});

/** A1: the search filters as a bar over Google and Scholar results. */
let searchBarHtml = '';
function renderSearchBar(): void {
  const url = activeTab()?.url ?? '';
  const bar = $('searchbar');
  const show = settings['search.bar'] !== false && isResults(url);
  if (bar.hidden === show) bar.hidden = !show;
  if (!show) return void ($('searchwords').hidden = true);
  const i = lang === 'tr' ? 1 : 2;
  const mode = String(settings['search.mode'] || 'none');
  const modes: [string, string, string][] = [['none', 'Genel', 'General'], ['lesson', 'Okul', 'School'], ['work', 'İş', 'Work'], ['code', 'Kod', 'Code'], ['shopping', 'Alışveriş', 'Shopping'], ['academic', 'Akademik', 'Academic'],
    ...Object.keys(parseCustomModes(settings['search.custom'])).map(n => ['c:' + n, n, n] as [string, string, string])];
  const range = settings['search.dateFrom'] || settings['search.dateTo'];
  // Scholar has no country filter and only filters by year.
  const keys = Object.keys(SEARCH_CHOICES).filter(k => mode !== 'academic' || !['search.country', 'search.time'].includes(k));
  const site = siteOfSearch(url);
  const picks = keys.map(k => {
    const v = String(settings[k] || 'any');
    const own = k === 'search.time' && range ? `${settings['search.dateFrom'] || '…'} – ${settings['search.dateTo'] || '…'}` : '';
    return `<button data-pick="${k}" class="${own || v !== 'any' ? 'on' : ''}">${esc(own || (SEARCH_CHOICES[k].find(x => x[0] === v) ?? SEARCH_CHOICES[k][0])[i])} ▾</button>`;
  }).join('');
  const any = mode !== 'none' || range || keys.some(k => settings[k] && settings[k] !== 'any');
  const html = modes.map(m => `<button data-mode="${esc(m[0])}" class="${m[0] === mode ? 'on' : ''}">${esc(m[i])}</button>`).join('') + '<span class="sep"></span>' + picks
    + `<button data-words class="${wordsOpen || Object.values(wordsOf(url)).some(Boolean) ? 'on' : ''}" aria-expanded="${wordsOpen}">${lang === 'tr' ? 'Kelimeler' : 'Words'} ▾</button>`
    + (site ? `<button data-site class="on" title="${lang === 'tr' ? 'Bütün sitelerde ara' : 'Search all sites'}">${esc(site)} ✕</button>` : '')
    + (any ? `<span class="sep"></span><button data-clear>${lang === 'tr' ? 'Temizle' : 'Clear'}</button>` : '');
  if (html !== searchBarHtml) bar.innerHTML = searchBarHtml = html;
  renderSearchWords(url);
}

// B1: exact phrase, words to leave out, words for the title. They are read from the search on screen and written back into it.
let wordsOpen = false;
let wordsFor = '';
const wordsForm = $<HTMLFormElement>('searchwords');
const wordsInput = (name: string) => wordsForm.elements.namedItem(name) as HTMLInputElement;
function renderSearchWords(url: string): void {
  wordsForm.hidden = !wordsOpen;
  if (!wordsOpen || wordsFor === url + lang) return;
  wordsFor = url + lang;
  const tr = lang === 'tr';
  const texts = tr ? [['Tam bu cümle', 'yapay zeka nedir'], ['Şu kelimeler olmasın', 'reklam satılık'], ['Başlıkta şunlar geçsin', 'rehber']] : [['Exactly this phrase', 'how to learn python'], ['Without these words', 'ad sale'], ['These words in the title', 'guide']];
  wordsForm.querySelectorAll('label').forEach((el, i) => {
    el.querySelector('span')!.textContent = texts[i][0];
    el.querySelector('input')!.placeholder = (tr ? 'örn. ' : 'e.g. ') + texts[i][1];
  });
  wordsForm.querySelector('.go')!.textContent = tr ? 'Ara' : 'Search';
  for (const [k, v] of Object.entries(wordsOf(url))) wordsInput(k).value = v;
}
wordsForm.addEventListener('submit', e => {
  e.preventDefault();
  api.invoke('search.words', wordsInput('exact').value, wordsInput('without').value, wordsInput('title').value);
});
wordsForm.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  wordsOpen = false;
  renderSearchBar();
});
$('searchbar').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  if (b.dataset.mode) api.invoke('settings.set', 'search.mode', b.dataset.mode);
  else if (b.dataset.pick) {
    const r = rectOf(b);
    api.invoke('search.pick', b.dataset.pick, r.left, r.bottom + 2);
  } else if ('words' in b.dataset) {
    wordsOpen = !wordsOpen;
    wordsFor = '';
    renderSearchBar();
    if (wordsOpen) wordsInput('exact').focus();
  } else if ('site' in b.dataset) api.invoke('search.site', '');
  else api.invoke('search.clear');
});

function renderTabs(): void {
  renderSearchBar();
  const born = noticeTabs();
  renderInsecure();
  const sb = $('btn-space');
  $('btn-media').hidden = !snap.media;
  $('btn-media').title = lang === 'tr' ? 'Mini oynatıcı' : 'Mini player';
  sb.hidden = !snap.space;
  sb.textContent = snap.space;
  sb.title = (lang === 'tr' ? 'Çalışma alanı' : 'Workspace') + (snap.isolated ? (lang === 'tr' ? ' · oturumu ayrı' : ' · own sign-ins') : '');
  sb.classList.toggle('isolated', snap.isolated);
  const existing = new Map<string, HTMLElement>();
  [...tabsEl.children].forEach(el => existing.set((el as HTMLElement).dataset.key ?? '', el as HTMLElement));
  const list: HTMLElement[] = [];
  let prevGroup = '';
  for (const tab of snap.tabs) {
    if (tab.groupId && tab.groupId !== prevGroup) {
      const g = snap.groups.find(x => x.id === tab.groupId);
      if (g) list.push(chipEl(g, snap.tabs.filter(x => x.groupId === g.id).length, existing));
    }
    prevGroup = tab.groupId;
    const el = tabEl(tab, existing);
    if (born.has(tab.id) && settings['appearance.tabAnim'] && settings['appearance.tabAnim'] !== 'none') {
      el.classList.add('born');
      el.addEventListener('animationend', () => el.classList.remove('born'), { once: true });
    }
    list.push(el);
  }
  existing.forEach(el => el.remove());
  list.forEach((el, i) => {
    if (tabsEl.children[i] !== el) tabsEl.insertBefore(el, tabsEl.children[i] ?? null);
  });
  for (const id of picked) if (!snap.tabs.some(t => t.id === id)) picked.delete(id);
  paintPicked();
  renderSplit();
  renderToolbar();
}

// ---- group chips
tabsEl.addEventListener('click', e => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('.group-chip');
  if (!chip || (e.target as HTMLElement).tagName === 'INPUT') return;
  const g = snap.groups.find(x => x.id === chip.dataset.gid);
  if (g) api.invoke('groups.update', g.id, { collapsed: !g.collapsed });
});
tabsEl.addEventListener('contextmenu', e => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('.group-chip');
  if (chip) {
    e.preventDefault();
    api.invoke('groups.menu', chip.dataset.gid);
  }
});
function renameGroup(gid: string): void {
  const chip = tabsEl.querySelector<HTMLElement>(`.group-chip[data-gid="${gid}"]`);
  const g = snap.groups.find(x => x.id === gid);
  if (!chip || !g) return;
  chip.innerHTML = `<span class="dot"></span><input class="gedit" maxlength="60" />`;
  const input = chip.querySelector('input')!;
  input.value = g.name;
  input.placeholder = L('groupName');
  input.focus();
  const done = (save: boolean) => {
    const v = input.value.trim();
    input.remove();
    if (save) api.invoke('groups.update', gid, { name: v });
    renderTabs();
  };
  input.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') done(true);
    if (ev.key === 'Escape') done(false);
  });
  input.addEventListener('blur', () => input.isConnected && done(true));
}
api.on('ui:group-rename', (gid: string) => setTimeout(() => renameGroup(gid), 50));

/** S1: how many tabs up the chain of openers this one is, up to 4. */
function treeDepth(tab: TabState): number {
  if (settings['tabs.tree'] !== true || settings['tabs.layout'] !== 'vertical' || tab.pinned) return 0;
  let d = 0;
  let cur: TabState | undefined = tab;
  const seen = new Set<number>();
  while (cur?.openerId !== undefined && d < 4 && !seen.has(cur.id)) {
    seen.add(cur.id);
    cur = snap.tabs.find(x => x.id === cur!.openerId);
    if (!cur || cur.pinned) break;
    d++;
  }
  return d;
}

// ---- split view divider
const divider = document.createElement('div');
divider.id = 'split-divider';
$('content').appendChild(divider);
function renderSplit(): void {
  const sp = snap.split;
  const show = !!sp && !sp.more.length && inSplit(snap.activeId);
  divider.hidden = !show;
  if (show && sp) divider.style.left = `calc((100% - 6px) * ${sp.ratio})`;
}
divider.addEventListener('pointerdown', e => {
  divider.setPointerCapture(e.pointerId);
  const r = $('content').getBoundingClientRect();
  const move = (ev: PointerEvent) => {
    const ratio = (ev.clientX - r.left) / r.width;
    divider.style.left = `calc((100% - 6px) * ${Math.min(0.85, Math.max(0.15, ratio))})`;
    api.invoke('split.ratio', ratio);
  };
  divider.addEventListener('pointermove', move);
  divider.addEventListener('pointerup', () => divider.removeEventListener('pointermove', move), { once: true });
});
divider.addEventListener('dblclick', () => api.invoke('split.swap'));

// H5: Ctrl or Shift click selects several tabs; the wheel walks through them.
const picked = new Set<number>();
function paintPicked(): void {
  tabsEl.querySelectorAll<HTMLElement>('.tab').forEach(t => t.classList.toggle('picked', picked.has(Number(t.dataset.id))));
}
let lastWheel = 0;
$('tabstrip').addEventListener('wheel', e => {
  if (settings['tabs.wheelSwitch'] === false || document.body.classList.contains('vertical') || e.ctrlKey || Date.now() - lastWheel < 80) return;
  const d = e.deltaY || e.deltaX;
  if (!d) return;
  lastWheel = Date.now();
  api.invoke('action', d > 0 ? 'tab.next' : 'tab.prev');
}, { passive: true });

tabsEl.addEventListener('mousedown', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  if (!el) return;
  const id = Number(el.dataset.id);
  if (e.button === 0 && (e.ctrlKey || e.shiftKey) && !(e.target as HTMLElement).closest('button')) {
    e.preventDefault();
    if (!picked.size) picked.add(snap.activeId);
    if (e.shiftKey) {
      const ids = snap.tabs.map(t => t.id);
      const [a, b] = [ids.indexOf(snap.activeId), ids.indexOf(id)].sort((x, y) => x - y);
      ids.slice(a, b + 1).forEach(i => picked.add(i));
    } else if (picked.has(id)) picked.delete(id);
    else picked.add(id);
    return paintPicked();
  }
  if (e.button === 0 && picked.size) {
    picked.clear();
    paintPicked();
  }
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
// A5: the tabs and groups from the keyboard. The menu key opens their menu by itself.
tabsEl.addEventListener('keydown', e => {
  const el = e.target as HTMLElement;
  if (!el.matches('.tab, .group-chip')) return;
  const all = [...tabsEl.querySelectorAll<HTMLElement>('.tab, .group-chip')].filter(x => x.offsetWidth > 0);
  const i = all.indexOf(el);
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
  if (to !== undefined) all[(to + all.length) % all.length]?.focus();
  else if (e.key === 'Enter' || e.key === ' ') {
    if (el.matches('.tab')) api.invoke('tabs.activate', Number(el.dataset.id));
    else el.click();
  } else if (e.key === 'Delete' && el.matches('.tab')) {
    (all[i + 1] ?? all[i - 1])?.focus();
    api.invoke('tabs.close', Number(el.dataset.id));
  } else return;
  e.preventDefault();
});
/** F6: to the next part of the window. */
api.on('ui:pane', (dir: number, inUi: boolean) => {
  const first = (id: string) => [...$(id).querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].find(x => x.offsetWidth > 0);
  const parts = [address, tabsEl.querySelector<HTMLElement>('.tab.active'), first('bookmarksbar'), first('findbar'), first('searchbar'), first('rail'), first('sidepanel')].filter((x): x is HTMLElement => !!x && x.offsetWidth > 0);
  const inside = parts.map(p => p === address ? $('toolbar') : p.closest('#tabs, #bookmarksbar, #findbar, #searchbar, #rail, #sidepanel'));
  const now = inUi ? inside.findIndex(p => p?.contains(document.activeElement)) : -1;
  const to = now < 0 ? (dir > 0 ? 0 : parts.length - 1) : now + dir;
  if (to < 0 || to >= parts.length) return void api.invoke('action', 'ui.page');
  parts[to].focus();
  if (parts[to] === address) address.select();
});
tabsEl.addEventListener('dblclick', e => {
  if (!(e.target as HTMLElement).closest('.tab')) api.invoke('action', 'tab.new');
});
tabsEl.addEventListener('contextmenu', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('.tab');
  if (!el) return;
  const id = Number(el.dataset.id);
  if (picked.size > 1 && picked.has(id)) api.invoke('tabs.menuMany', [...picked]);
  else api.invoke('tabs.menu', id);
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
  const after = document.body.classList.contains('vertical') ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
  tabsEl.insertBefore(dragged, after ? over.nextSibling : over);
});
tabsEl.addEventListener('dragend', e => {
  // Dropped outside the window or well below the tab strip: the tab gets its own window.
  const outside = e.screenX < window.screenX || e.screenY < window.screenY || e.screenX > window.screenX + window.outerWidth || e.screenY > window.screenY + window.outerHeight;
  const below = !document.body.classList.contains('vertical') && e.clientY > 140;
  if (dragId >= 0 && (outside || below)) {
    tabsEl.querySelector('.tab.dragging')?.classList.remove('dragging');
    api.invoke('tabs.detach', dragId, e.screenX, e.screenY);
    dragId = -1;
    return;
  }
  const dragged = tabsEl.querySelector<HTMLElement>(`.tab[data-id="${dragId}"]`);
  dragged?.classList.remove('dragging');
  if (dragged) {
    const idx = [...tabsEl.querySelectorAll('.tab')].indexOf(dragged);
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
  // B4: the short form is only for reading; the full address comes back on focus.
  const shown = settings['appearance.fullAddress'] === false ? url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : url;
  if (!editing) address.value = url.startsWith('zelvo://newtab') ? '' : shown;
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
  document.body.classList.toggle('private-tab', !!tab?.private);
  const badge = $('private-badge');
  badge.hidden = !tab?.private;
  if (tab?.private) badge.innerHTML = icon('incognito', 14) + (lang === 'tr' ? ' Gizli' : ' Private');
  const shield = $('btn-shield');
  const blocking = settings['privacy.adblock'] !== false || settings['privacy.trackers'] !== false;
  shield.hidden = !blocking || !/^https?:/.test(url);
  const count = tab?.blocked ?? 0;
  shield.querySelector('svg')?.remove();
  shield.insertAdjacentHTML('afterbegin', icon('shield', 15));
  $('shield-count').textContent = settings['privacy.adblockBadge'] !== false && count ? (count > 99 ? '99+' : String(count)) : '';
  shield.title = lang === 'tr' ? `Engelleyici: bu sayfada ${count} istek engellendi` : `Blocker: ${count} requests blocked on this page`;
  document.title = tab?.title ? `${tab.title} — Zelvo` : 'Zelvo';
}

$('newtab').addEventListener('click', () => api.invoke('action', 'tab.new'));
$('btn-back').addEventListener('click', () => api.invoke('nav.back'));
$('btn-forward').addEventListener('click', () => api.invoke('nav.forward'));
$('btn-reload').addEventListener('click', () => api.invoke(activeTab()?.loading ? 'nav.stop' : 'nav.reload'));
$('btn-home').addEventListener('click', () => api.invoke('action', 'nav.home'));
$('btn-shield').addEventListener('click', () => {
  const r = rectOf($('btn-shield'));
  api.invoke('adblock.menu', r.left, r.bottom + 4);
});
$('btn-filter').addEventListener('click', () => {
  const r = rectOf($('btn-filter'));
  api.invoke('search.menu', r.left, r.bottom + 4);
});
$('btn-star').addEventListener('click', () => api.invoke('action', 'bookmark.toggle').then(renderToolbar));
$('btn-downloads').addEventListener('click', () => api.invoke('action', 'open.downloads'));
$('btn-menu').addEventListener('click', () => {
  const r = rectOf($('btn-menu'));
  api.invoke('menu.main', r.right, r.bottom + 4);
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
  const shots = await api.invoke<{ x: number; y: number; width: number; height: number; data: string }[]>('layout.freeze');
  if (!frozen) return; // closed meanwhile
  freezeShot.innerHTML = '';
  for (const s of shots) {
    const img = document.createElement('img');
    img.src = s.data;
    img.style.cssText = `position:absolute;left:${s.x}px;top:${s.y}px;width:${s.width}px;height:${s.height}px`;
    freezeShot.appendChild(img);
  }
  freezeShot.classList.add('on');
}

function unfreeze(): void {
  if (!frozen) return;
  frozen = false;
  freezeShot.classList.remove('on');
  freezeShot.innerHTML = '';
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
  const below = !document.body.classList.contains('bar-bottom');
  sugEl.style.top = below ? r.bottom + 6 + 'px' : 'auto';
  sugEl.style.bottom = below ? 'auto' : innerHeight - r.top + 6 + 'px';
  sugEl.style.width = r.width + 'px';
  const iconFor: Record<Suggestion['type'], string> = { search: 'search', url: 'globe', history: 'clock', bookmark: 'star', calc: 'calc', tab: 'tabs', page: 'file' };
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
  const full = activeTab()?.url ?? '';
  if (!full.startsWith('zelvo://newtab')) address.value = full;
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
    if (sel >= 0 && sugs[sel].type !== 'calc') address.value = sugs[sel].type === 'search' ? sugs[sel].title : sugs[sel].url;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = sel >= 0 && sugs[sel].type !== 'calc' ? sugs[sel] : null;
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
  if (s.type === 'calc') {
    api.invoke('clipboard.write', s.title.split(' = ').pop());
    return;
  }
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
  drawFind();
  look(0);
}

// B2: with "each word" on, the words are looked for one by one, each in its own colour.
let multi = localStorage.getItem('find.multi') === '1';
let onlyWord = -1;
let findSeq = 0;
function drawFind(): void {
  const tr = lang === 'tr';
  const b = $('find-multi');
  b.textContent = tr ? 'Her kelime ayrı renk' : 'Colour each word';
  b.title = tr ? 'Kelimeleri ayrı ayrı bul. Birlikte kalacakları tırnak içine yaz: "yapay zeka" ödev' : 'Find each word on its own. Keep words together with quotes: "machine learning" homework';
  b.setAttribute('aria-pressed', String(multi));
  $('find-prev').title = tr ? 'Önceki (Shift+Enter)' : 'Previous (Shift+Enter)';
  $('find-next').title = tr ? 'Sonraki (Enter)' : 'Next (Enter)';
  $('find-close').title = tr ? 'Kapat (Esc)' : 'Close (Esc)';
  findInput.placeholder = multi ? (tr ? 'Birkaç kelime yaz' : 'Type a few words') : (tr ? 'Sayfada bul' : 'Find in page');
  if (!multi) $('find-words').innerHTML = '';
}
/** 0 a new search, 1 the next hit, -1 the one before. */
async function look(step: number): Promise<void> {
  if (!multi) {
    if (!findInput.value) $('find-count').textContent = '';
    return void api.invoke('find', findInput.value, step >= 0, step !== 0);
  }
  if (!step) onlyWord = -1;
  const my = ++findSeq;
  const r = await api.invoke<{ words: { word: string; count: number; color: string }[]; at: number; total: number } | null>('find.words', findInput.value, step, onlyWord);
  if (my !== findSeq || !r || findBar.hidden) return;
  $('find-words').innerHTML = r.words.map((w, i) => `<button data-w="${i}" class="${i === onlyWord ? 'on' : ''}${w.count ? '' : ' none'}" style="--wc:${w.color}" aria-pressed="${i === onlyWord}" title="${lang === 'tr' ? 'Yalnızca bunun üzerinde gez' : 'Step through this one only'}">${esc(w.word)} ${w.count >= 2000 ? '2000+' : w.count}</button>`).join('');
  $('find-count').textContent = !r.words.length ? '' : r.total ? `${r.at}/${r.total}` : L('noResults');
}
$('find-multi').addEventListener('click', () => {
  api.invoke('find.stop');
  multi = !multi;
  localStorage.setItem('find.multi', multi ? '1' : '');
  drawFind();
  findInput.focus();
  look(0);
});
$('find-words').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-w]');
  if (!b) return;
  onlyWord = onlyWord === Number(b.dataset.w) ? -1 : Number(b.dataset.w);
  look(1);
});
function closeFind(): void {
  findBar.hidden = true;
  $('find-count').textContent = '';
  $('find-words').innerHTML = '';
  api.invoke('find.stop');
  api.invoke('action', 'ui.page');
}
findInput.addEventListener('input', () => look(0));
findInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') look(e.shiftKey ? -1 : 1);
  if (e.key === 'Escape') {
    e.stopPropagation();
    closeFind();
  }
});
$('find-next').addEventListener('click', () => look(1));
$('find-prev').addEventListener('click', () => look(-1));
$('find-close').addEventListener('click', closeFind);

// ---------------------------------------------------------------- layout
/** Rectangles sent to the main process are in real pixels; the interface may be zoomed (appearance.uiScale). */
function rectOf(el: HTMLElement): { x: number; y: number; left: number; right: number; top: number; bottom: number; width: number; height: number } {
  const r = el.getBoundingClientRect();
  const z = (Number(settings['appearance.uiScale']) || 100) / 100;
  return { x: r.x * z, y: r.y * z, left: r.left * z, right: r.right * z, top: r.top * z, bottom: r.bottom * z, width: r.width * z, height: r.height * z };
}
let lastBounds = '';
function sendBounds(): void {
  const r = rectOf($('content'));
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
  if (multi) return;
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
  if (settings['appearance.startupAnimation']) splash();
  sound('start');
  showUpdate(init.update);
  $('dl-badge').hidden = init.downloads === 0;
  renderBookmarksBar();
  sendBounds();
})();

// ---------------------------------------------------------------- command bar & lock screen
const overlays = setupOverlays(api, () => lang, () => { freeze(); }, unfreeze);
api.on('ui:command', (mode?: string) => overlays.openCommand(mode));
$('site-icon').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  $('site-icon').click();
});
$('site-icon').addEventListener('click', () => {
  const r = rectOf($('site-icon'));
  api.invoke('site.info', r.left, r.bottom);
});
$('btn-space').addEventListener('click', () => api.invoke('spaces.menu'));
$('btn-media').innerHTML = icon('music', 18);
const openPlayer = () => {
  const r = rectOf($($('btn-media').hidden ? 'btn-downloads' : 'btn-media'));
  api.invoke('media.player', r.right, r.bottom + 4);
};
$('btn-media').addEventListener('click', openPlayer);
api.on('ui:player', openPlayer);
api.on('ui:lock', (on: boolean) => overlays.setLocked(on));

// ---------------------------------------------------------------- toast & QR (E6)
let toastTimer = 0;
api.on('ui:toast', showToast);
function showToast(msg: string | { text: string; action?: { label: string; id: string }; sticky?: boolean }): void {
  const el = $('toast');
  const m = typeof msg === 'string' ? { text: msg } : msg;
  el.textContent = m.text;
  if (m.action) {
    const b = document.createElement('button');
    b.className = 'pill';
    b.textContent = m.action.label;
    const id = m.action.id;
    b.onclick = () => {
      el.hidden = true;
      requestAnimationFrame(sendBounds);
      api.invoke('action', id);
    };
    const x = document.createElement('button');
    x.className = 'x';
    x.textContent = '×';
    x.onclick = () => {
      el.hidden = true;
      requestAnimationFrame(sendBounds);
    };
    el.append(b, x);
  }
  const wasHidden = el.hidden;
  el.hidden = false;
  if (wasHidden) requestAnimationFrame(sendBounds);
  clearTimeout(toastTimer);
  const hide = () => {
    el.hidden = true;
    requestAnimationFrame(sendBounds);
  };
  toastTimer = window.setTimeout(hide, m.sticky ? 30000 : 3200);
}
const qrEl = $('qr');
const closeQr = () => {
  if (qrEl.hidden) return;
  qrEl.hidden = true;
  unfreeze();
};
api.on('ui:qr', async (d: { url: string; svg: string; title: string }) => {
  await freeze();
  qrEl.querySelector('.code')!.innerHTML = d.svg;
  qrEl.querySelector('.qt')!.textContent = d.title;
  qrEl.querySelector('.qu')!.textContent = d.url;
  qrEl.querySelector('.qh')!.textContent = lang === 'tr' ? 'Telefonunun kamerasıyla okut. Kapatmak için tıkla veya Esc.' : 'Scan with your phone camera. Click or press Esc to close.';
  qrEl.hidden = false;
});
qrEl.addEventListener('mousedown', closeQr);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeQr();
});

// ---------------------------------------------------------------- side panel (E1)
interface PanelApp { id: string; title: string; url: string; icon: string }
const sidepanel = $('sidepanel');
const panelHost = $('panel-host');
let panelApps: PanelApp[] = [];
let panelApp = localStorage.getItem('zelvo.panelApp') || 'notes';
let panelOpen = false;

async function renderPanelHead(): Promise<void> {
  panelApps = (await api.invoke<PanelApp[]>('panel.apps')) ?? [];
  if (!panelApps.some(a => a.id === panelApp)) panelApp = panelApps[0]?.id ?? '';
  sidepanel.querySelector('.apps')!.innerHTML = panelApps.map(a => {
    let fav = icon(a.icon, 17);
    if (a.id.startsWith('c:')) {
      try { fav = `<img src="https://${esc(new URL(a.url).hostname)}/favicon.ico" alt="" />`; } catch { /* ignore */ }
    }
    return `<button class="papp${a.id === panelApp ? ' on' : ''}" data-app="${esc(a.id)}" title="${esc(a.title)}">${fav}</button>`;
  }).join('');
  sidepanel.querySelector('.ptitle')!.textContent = panelApps.find(a => a.id === panelApp)?.title ?? '';
  sidepanel.querySelectorAll<HTMLImageElement>('.apps img').forEach(img => img.addEventListener('error', () => img.replaceWith(document.createRange().createContextualFragment(icon('globe', 17)))));
}

function sendPanelBounds(): void {
  if (!panelOpen) return;
  sidepanel.querySelector('.ptitle')!.textContent = panelApps.find(a => a.id === panelApp)?.title ?? '';
  const r = rectOf(panelHost);
  api.invoke('panel.show', panelApp, { x: r.x, y: r.y, width: r.width, height: r.height });
}

// The always-visible strip: panel apps first, then quick links.
const RAIL_LINKS: { key: string; action: string; icon: string; tr: string; en: string }[] = [
  { key: 'panel.railHistory', action: 'open.history', icon: 'clock', tr: 'Geçmiş', en: 'History' },
  { key: 'panel.railBookmarks', action: 'open.bookmarks', icon: 'star', tr: 'Yer imleri', en: 'Bookmarks' },
  { key: 'panel.railDownloads', action: 'open.downloads', icon: 'download', tr: 'İndirmeler', en: 'Downloads' },
  { key: 'panel.railReading', action: 'open.reading', icon: 'file', tr: 'Okuma', en: 'Reading' },
  { key: 'panel.railTasks', action: 'open.tasks', icon: 'cpu', tr: 'Görevler', en: 'Tasks' },
  { key: 'panel.railSettings', action: 'open.settings', icon: 'menu', tr: 'Ayarlar', en: 'Settings' },
];
const rail = $('rail');
let statsTimer = 0;
async function pollStats(): Promise<void> {
  clearInterval(statsTimer);
  const box = document.getElementById('rail-stats');
  if (!box) return;
  const tick = async () => {
    const el = document.getElementById('rail-stats');
    if (!el) return clearInterval(statsTimer);
    if (document.hidden) return;
    const s = await api.invoke<{ cpu: number; ram: number; appCpu: number; appRam: number; ramTotal: number; disk: number; down: number; up: number }>('sys.stats', settings['panel.railStatsDetail'] === true);
    if (!s) return;
    const tr = lang === 'tr';
    el.querySelector<HTMLElement>('[data-s=cpu] b')!.textContent = s.cpu + '%';
    el.querySelector<HTMLElement>('[data-s=ram] b')!.textContent = s.ram + '%';
    const speed = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'M' : Math.round(n / 1024) + 'K');
    const dk = el.querySelector<HTMLElement>('[data-s=disk] b');
    if (dk) dk.textContent = s.disk + '%';
    const nt = el.querySelector<HTMLElement>('[data-s=net] b');
    if (nt) nt.textContent = speed(s.down);
    el.querySelector<HTMLElement>('[data-s=cpu]')!.classList.toggle('hot', s.cpu >= 85);
    el.querySelector<HTMLElement>('[data-s=ram]')!.classList.toggle('hot', s.ram >= 90);
    el.title = tr
      ? `Sistem: CPU %${s.cpu}, RAM %${s.ram} (${Math.round(s.ramTotal / 1024)} GB), disk %${s.disk}\nAğ: ↓ ${speed(s.down)}B/sn, ↑ ${speed(s.up)}B/sn\nZelvo: CPU %${s.appCpu}, RAM ${s.appRam} MB`
      : `System: CPU ${s.cpu}%, RAM ${s.ram}% (${Math.round(s.ramTotal / 1024)} GB), disk ${s.disk}%\nNetwork: ↓ ${speed(s.down)}B/s, ↑ ${speed(s.up)}B/s\nZelvo: CPU ${s.appCpu}%, RAM ${s.appRam} MB`;
  };
  tick();
  statsTimer = window.setInterval(tick, 2000);
}
interface RailItem { id: string; html: (lab: (t: string) => string) => string }
async function renderRail(): Promise<void> {
  const on = settings['panel.rail'] !== false && settings['panel.enabled'] !== false;
  rail.hidden = !on;
  document.body.classList.toggle('rail-right', settings['panel.side'] === 'right');
  document.body.classList.toggle('rail-auto', settings['panel.railAutoHide'] === true);
  document.documentElement.style.setProperty('--rail', (Number(settings['panel.railSize']) || 36) + 'px');
  if (!on) return;
  // Asked every time, so an app added or removed in settings shows at once.
  panelApps = (await api.invoke<PanelApp[]>('panel.apps')) ?? [];
  const labels = settings['panel.railLabels'] === true;
  const lab = (t: string) => (labels ? `<span>${esc(t)}</span>` : '');
  const favicon = (url: string) => { try { return `<img src="https://${esc(new URL(url).hostname)}/favicon.ico" alt="" />`; } catch { return icon('globe', 20); } };
  const items: RailItem[] = [];
  for (const a of panelApps) {
    items.push({ id: 'a:' + a.id, html: l => `<button class="rb${panelOpen && a.id === panelApp ? ' on' : ''}" draggable="true" data-rid="a:${esc(a.id)}" data-app="${esc(a.id)}" title="${esc(a.title)}">${a.id.startsWith('c:') ? favicon(a.url) : icon(a.icon, 20)}${l(a.title)}</button>` });
  }
  for (const l of RAIL_LINKS) {
    if (settings[l.key] === false || (l.key === 'panel.railTasks' && settings[l.key] !== true)) continue;
    const name = lang === 'tr' ? l.tr : l.en;
    items.push({ id: 'l:' + l.action, html: lb => `<button class="rb" draggable="true" data-rid="l:${l.action}" data-action="${l.action}" title="${esc(name)}">${icon(l.icon, 20)}${lb(name)}</button>` });
  }
  let custom: { title: string; url: string }[] = [];
  try { custom = JSON.parse(String(settings['panel.railCustom'] || '[]')); } catch { /* ignore */ }
  for (const c of custom) {
    items.push({ id: 'u:' + c.url, html: lb => `<button class="rb" draggable="true" data-rid="u:${esc(c.url)}" data-url="${esc(c.url)}" title="${esc(c.title)}">${favicon(c.url)}${lb(c.title)}</button>` });
  }
  const order = String(settings['panel.railOrder'] || '').split('|').filter(Boolean);
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? 1e6 : i; };
  items.sort((a, b) => rank(a.id) - rank(b.id));
  const clock = settings['panel.railClock'] === true ? '<div class="clock"><b id="rail-time"></b><span id="rail-batt"></span></div>' : '';
  const detail = settings['panel.railStatsDetail'] === true;
  const stats = settings['panel.railStats'] !== false ? `<div id="rail-stats" class="stats"><div data-s="cpu">CPU<b>–</b></div><div data-s="ram">RAM<b>–</b></div>${detail ? `<div data-s="disk">${lang === 'tr' ? 'DİSK' : 'DISK'}<b>–</b></div><div data-s="net">↓<b>–</b></div>` : ''}<button id="mem-free" title="${lang === 'tr' ? 'Belleği temizle: görünmeyen sekmeleri uyutur, önbelleği boşaltır (yarım kalan formlar silinebilir)' : 'Free memory: puts hidden tabs to sleep and empties the cache (unfinished forms may be lost)'}">${lang === 'tr' ? 'Temizle' : 'Free'}</button></div>` : '';
  rail.innerHTML = items.map(i => i.html(lab)).join('') + '<div class="grow"></div>' + clock + stats;
  rail.querySelectorAll<HTMLImageElement>('img').forEach(img => img.addEventListener('error', () => img.replaceWith(document.createRange().createContextualFragment(icon('globe', 20)))));
  document.getElementById('mem-free')?.addEventListener('click', async e => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    const r = await api.invoke<{ tabs: number; mb: number }>('memory.free');
    b.disabled = false;
    if (r) showToast(lang === 'tr' ? `Bellek temizlendi: ${r.tabs} sekme uyutuldu, yaklaşık ${r.mb} MB boşaldı.` : `Memory freed: ${r.tabs} tabs put to sleep, about ${r.mb} MB released.`);
  });
  pollStats();
  tickClock();
}
let clockTimer = 0;
async function tickClock(): Promise<void> {
  clearInterval(clockTimer);
  const t = document.getElementById('rail-time');
  if (!t) return;
  const paint = async () => {
    const el = document.getElementById('rail-time');
    if (!el) return clearInterval(clockTimer);
    el.textContent = new Date().toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
    const b = await (navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery?.().catch(() => null);
    const bt = document.getElementById('rail-batt');
    if (bt) bt.textContent = b ? `${b.charging ? '⚡' : ''}${Math.round(b.level * 100)}%` : '';
  };
  paint();
  clockTimer = window.setInterval(paint, 15000);
}
rail.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.rb');
  if (!b) return;
  if (b.dataset.action) return void api.invoke('action', b.dataset.action);
  if (b.dataset.url) return void api.invoke('tabs.new', b.dataset.url);
  const id = b.dataset.app!;
  if (panelOpen && panelApp === id) return void setPanel(false);
  panelApp = id;
  localStorage.setItem('zelvo.panelApp', panelApp);
  if (panelOpen) {
    sidepanel.querySelectorAll('.papp').forEach(x => x.classList.toggle('on', (x as HTMLElement).dataset.app === id));
    sendPanelBounds();
    renderRail();
  } else setPanel(true);
});

async function setPanel(open: boolean): Promise<void> {
  panelOpen = open && settings['panel.enabled'] !== false;
  renderRail();
  sidepanel.hidden = !panelOpen;
  $('btn-panel').classList.toggle('on', panelOpen);
  if (panelOpen) {
    sidepanel.style.width = (Number(settings['panel.width']) || 400) + 'px';
    await renderPanelHead();
    requestAnimationFrame(() => { sendBounds(); sendPanelBounds(); });
  } else {
    api.invoke('panel.hide');
    requestAnimationFrame(sendBounds);
  }
}

$('btn-panel').innerHTML = icon('panel', 18);
$('btn-panel').title = lang === 'tr' ? 'Yan panel (Ctrl+Shift+E)' : 'Side panel (Ctrl+Shift+E)';
$('panel-reload').innerHTML = icon('reload', 15);
$('panel-close').innerHTML = icon('close', 15);
$('btn-panel').addEventListener('click', () => setPanel(!panelOpen));
$('panel-close').addEventListener('click', () => setPanel(false));
$('panel-reload').addEventListener('click', () => api.invoke('panel.reload'));
api.on('ui:panel-toggle', () => setPanel(!panelOpen));
sidepanel.querySelector('.apps')!.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-app]');
  if (!b) return;
  panelApp = b.dataset.app!;
  localStorage.setItem('zelvo.panelApp', panelApp);
  sidepanel.querySelectorAll('.papp').forEach(x => x.classList.toggle('on', x === b));
  sidepanel.querySelector('.ptitle')!.textContent = panelApps.find(a => a.id === panelApp)?.title ?? '';
  sendPanelBounds();
});
new ResizeObserver(() => sendPanelBounds()).observe(panelHost);

// Drag the left edge to resize the panel.
sidepanel.querySelector('.grip')!.addEventListener('pointerdown', ev => {
  const e0 = ev as PointerEvent;
  const startX = e0.clientX;
  const startW = sidepanel.getBoundingClientRect().width;
  freeze();
  const move = (e: PointerEvent) => {
    const dx = settings['panel.side'] === 'right' ? startX - e.clientX : e.clientX - startX;
    sidepanel.style.width = Math.min(760, Math.max(280, startW + dx)) + 'px';
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    unfreeze();
    api.invoke('panel.width', sidepanel.getBoundingClientRect().width);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
});
window.addEventListener('zelvo-settings', () => {
  renderRail();
  $('btn-panel').hidden = settings['panel.enabled'] === false;
  $('btn-panel').title = lang === 'tr' ? 'Yan panel (Ctrl+Shift+E)' : 'Side panel (Ctrl+Shift+E)';
  if (!panelOpen) return;
  if (settings['panel.enabled'] === false) setPanel(false);
  else renderPanelHead().then(sendPanelBounds);
});

// ---------------------------------------------------------------- focus mode (E5)
let focusState = { on: false, until: 0 };
let focusTick = 0;
function renderFocus(): void {
  const tr = lang === 'tr';
  document.body.classList.toggle('focus', focusState.on);
  $('focus-pill').hidden = !focusState.on;
  if (!focusState.on) return;
  let text = tr ? 'Odak modu' : 'Focus mode';
  if (focusState.until) {
    const left = Math.max(0, focusState.until - Date.now());
    const m = Math.floor(left / 60000);
    const sec = Math.floor((left % 60000) / 1000);
    text += ` · ${m}:${String(sec).padStart(2, '0')}`;
  }
  $('focus-pill').querySelector('.ft')!.textContent = text;
  $('focus-stop').textContent = tr ? 'Bitir' : 'End';
}
api.on('ui:focus', (st: { on: boolean; until: number }) => {
  focusState = st;
  clearInterval(focusTick);
  if (st.on && st.until) focusTick = window.setInterval(renderFocus, 1000);
  renderFocus();
  requestAnimationFrame(sendBounds);
});
$('focus-stop').addEventListener('click', () => api.invoke('focus.toggle'));

// ---------------------------------------------------------------- startup animation & sounds (L4)
api.on('ui:download-done', () => sound('done'));
function splash(): void {
  const el = document.createElement('div');
  el.id = 'splash';
  el.innerHTML = '<img src="zelvo://assets/logo/zelvo.svg" alt="" />';
  document.body.append(el);
  setTimeout(() => el.remove(), 480);
}

// B1: the address bar's own menu, with "paste and go".
address.addEventListener('contextmenu', e => {
  e.preventDefault();
  address.focus();
  api.invoke('address.menu');
});

// B6: drag the lock icon onto the bookmarks bar.
const lockIcon = $('site-icon');
lockIcon.draggable = true;
lockIcon.addEventListener('dragstart', e => {
  const tab = activeTab();
  if (!tab || !e.dataTransfer) return;
  e.dataTransfer.setData('application/x-zelvo-page', JSON.stringify([tab.url, tab.title]));
  e.dataTransfer.setData('text/uri-list', tab.url);
});
$('bookmarksbar').addEventListener('dragover', e => {
  if (e.dataTransfer?.types.includes('application/x-zelvo-page')) e.preventDefault();
});
$('bookmarksbar').addEventListener('drop', e => {
  const data = e.dataTransfer?.getData('application/x-zelvo-page');
  if (!data) return;
  e.preventDefault();
  const [url, title] = JSON.parse(data) as [string, string];
  api.invoke('bookmarks.drop', url, title);
});

// A1: type a name straight into the tab. An empty name goes back to the page title.
function editTab(id: number, field: 'name' | 'note'): void {
  const label = tabsEl.querySelector<HTMLElement>(`.tab[data-id="${id}"] .title`);
  const tab = snap.tabs.find(t => t.id === id);
  if (!label || !tab) return;
  const input = document.createElement('input');
  input.className = 'gedit';
  input.maxLength = field === 'note' ? 120 : 80;
  input.value = tab[field] ?? '';
  input.placeholder = field === 'note' ? (lang === 'tr' ? 'Not: sonra bak…' : 'Note: read later…') : tab.title;
  label.replaceChildren(input);
  input.focus();
  const done = (save: boolean) => {
    const v = input.value;
    input.remove();
    if (save) api.invoke(field === 'note' ? 'tabs.note' : 'tabs.rename', id, v);
    renderTabs();
  };
  input.addEventListener('mousedown', e => e.stopPropagation());
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') done(true);
    if (e.key === 'Escape') done(false);
  });
  input.addEventListener('blur', () => input.isConnected && done(true));
}
api.on('ui:tab-rename', (id: number) => setTimeout(() => editTab(id, 'name'), 50));
api.on('ui:tab-note', (id: number) => setTimeout(() => editTab(id, 'note'), 50));

// F3: the toolbar comes back while the pointer is on the top area or the address bar is in use.
let concealTimer: ReturnType<typeof setTimeout> | undefined;
$('chrome').addEventListener('mouseenter', () => {
  clearTimeout(concealTimer);
  document.body.classList.add('reveal');
});
$('chrome').addEventListener('mouseleave', () => {
  concealTimer = setTimeout(() => document.body.classList.remove('reveal'), 700);
});
address.addEventListener('focus', () => document.body.classList.add('reveal'));

// U3: records the active tab's picture and sound with the browser's own capture, to a WebM file.
let tabRec: MediaRecorder | null = null;
api.on('ui:record', async (what: string) => {
  if (what === 'stop') return void tabRec?.stop();
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    await api.invoke('record.state', true);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus' });
    tabRec = rec;
    rec.ondataavailable = async e => e.data.size && api.invoke('record.chunk', new Uint8Array(await e.data.arrayBuffer()));
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      tabRec = null;
      await new Promise(r => setTimeout(r, 300));
      await api.invoke('record.state', false);
      api.invoke('action', 'tab.recordDone');
    };
    stream.getVideoTracks()[0].addEventListener('ended', () => rec.state !== 'inactive' && rec.stop());
    rec.start(1000);
  } catch {
    api.invoke('action', 'tab.recordFail');
  }
});

// A1: drag the strip's buttons into the order you like; A2: right-click for the strip's own menu.
let railDrag = '';
rail.addEventListener('dragstart', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.rb');
  if (!b) return;
  railDrag = b.dataset.rid ?? '';
  e.dataTransfer?.setData('text/plain', railDrag);
});
rail.addEventListener('dragover', e => {
  if (railDrag) e.preventDefault();
});
rail.addEventListener('drop', e => {
  e.preventDefault();
  const over = (e.target as HTMLElement).closest<HTMLElement>('.rb');
  if (!railDrag || !over || over.dataset.rid === railDrag) return void (railDrag = '');
  const ids = [...rail.querySelectorAll<HTMLElement>('.rb')].map(x => x.dataset.rid!).filter(x => x !== railDrag);
  ids.splice(ids.indexOf(over.dataset.rid!), 0, railDrag);
  railDrag = '';
  api.invoke('settings.set', 'panel.railOrder', ids.join('|'));
});
rail.addEventListener('contextmenu', e => {
  e.preventDefault();
  api.invoke('rail.menu', (e.target as HTMLElement).closest<HTMLElement>('.rb')?.dataset.rid ?? '');
});
