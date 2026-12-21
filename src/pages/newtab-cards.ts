import { api, settings, esc, $, hostOf } from './common';
import { icon } from '../shared/icons';
import { CARDS, currentPage, dropCard, pagePatch, parseSizes, type Sizes } from '../shared/newtab';
import { filtersFromSettings, buildGoogleUrl } from '../shared/search';

// The cards under the tiles. Private tabs never start this module, so they show none of this.
interface Todo { id: string; text: string; done: boolean }
interface Download { id: string; filename: string; state: string }
let on = false;
let frequent: { url: string; title: string }[] = [];
let terms: { q: string; n: number }[] = [];
let closed: { urls: { url: string; title: string }[]; session: number } = { urls: [], session: 0 };
let todo: Todo[] = [];
let downloads: Download[] = [];

const T = (tr: string, en: string) => (settings['general.language'] === 'en' ? en : tr);
let rowsFor = '';
/** A taller card shows more rows. */
const rows = () => {
  const h = currentPage(settings).sizes[rowsFor]?.[1] ?? 0;
  return Math.max(Number(settings['newtab.cardRows']) || 5, h ? Math.floor((h - 50) / 30) : 0);
};
const hiddenHosts = () => String(settings['newtab.frequentHidden'] || '').split(',').filter(Boolean);
const name = (url: string) => hostOf(url).replace(/^www\./, '');
const empty = (s: string) => `<div class="none">${esc(s)}</div>`;
const fav = (url: string) => (/^https?:/.test(url) ? `<img src="https://${esc(hostOf(url))}/favicon.ico" alt="" />` : '');
const x = (attr: string) => `<button class="icon-btn rx" ${attr} title="${T('Kaldır', 'Remove')}">${icon('close', 12)}</button>`;
const finished = () => downloads.filter(d => d.state === 'completed');

const BODY: Record<string, () => string> = {
  frequent: () => {
    const off = new Set(hiddenHosts());
    const list = frequent.filter(s => !off.has(hostOf(s.url))).slice(0, rows());
    return list.map(s => `<div class="cr"><a href="${esc(s.url)}" title="${esc(s.title)}">${fav(s.url)}<span>${esc(name(s.url))}</span></a><button class="icon-btn rx" data-pin="${esc(s.url)}" title="${T('Hızlı erişime ekle', 'Add to quick access')}">${icon('plus', 12)}</button>${x(`data-hide="${esc(hostOf(s.url))}"`)}</div>`).join('')
      || empty(T('Gezindikçe dolar.', 'Fills up as you browse.'));
  },
  searches: () => terms.slice(0, rows()).map(t => `<div class="cr"><a href="${esc(buildGoogleUrl(t.q, filtersFromSettings(settings)))}" title="${esc(t.q)}"><span>${esc(t.q)}</span></a>${x(`data-term="${esc(t.q)}"`)}</div>`).join('')
    || empty(T('Henüz arama yok.', 'No searches yet.')),
  closed: () => (closed.session ? `<button class="btn" data-session>${T(`Geçen oturumu aç (${closed.session} sekme)`, `Reopen last session (${closed.session} tabs)`)}</button>` : '')
    + (closed.urls.slice(0, rows()).map(c => `<div class="cr"><a href="${esc(c.url)}" title="${esc(c.url)}">${fav(c.url)}<span>${esc(c.title || name(c.url))}</span></a></div>`).join('')
      || (closed.session ? '' : empty(T('Kapatılan sekme yok.', 'No closed tabs.')))),
  todo: () => `<form id="todo-form"><input id="todo-new" maxlength="200" autocomplete="off" placeholder="${T('Yeni iş ekle…', 'Add a task…')}" /></form><div class="todo-list">`
    + todo.map(t => `<div class="cr${t.done ? ' done' : ''}"><label><input type="checkbox" data-todo="${esc(t.id)}" ${t.done ? 'checked' : ''} /><span>${esc(t.text)}</span></label>${x(`data-todorm="${esc(t.id)}"`)}</div>`).join('')
    + `</div>${todo.some(t => t.done) ? `<button class="btn ghost" data-tododone>${T('Bitenleri sil', 'Clear finished')}</button>` : ''}`,
  downloads: () => finished().slice(0, rows()).map(d => `<div class="cr"><button class="lnk" data-open="${esc(d.id)}" title="${esc(d.filename)}"><span>${esc(d.filename)}</span></button><button class="icon-btn rx" data-show="${esc(d.id)}" title="${T('Klasörde göster', 'Show in folder')}">${icon('folder', 12)}</button></div>`).join('')
    || empty(T('İndirilen dosya yok.', 'No downloads.')),
};

function paint(id: string): void {
  const el = document.querySelector<HTMLElement>(`#cards [data-card="${id}"] .cb`);
  if (!el) return;
  // Text being typed into the to-do box survives a redraw.
  const typed = id === 'todo' ? el.querySelector<HTMLInputElement>('#todo-new') : null;
  const keep = typed ? { v: typed.value, f: document.activeElement === typed } : null;
  rowsFor = id;
  el.innerHTML = BODY[id]();
  el.querySelectorAll('img').forEach(i => i.addEventListener('error', () => i.remove()));
  if (!keep) return;
  const i = $<HTMLInputElement>('#todo-new');
  i.value = keep.v;
  if (keep.f) i.focus();
}

export function renderCards(): void {
  const el = $('#cards');
  const page = currentPage(settings);
  const list = on && settings['newtab.simple'] !== true ? page.cards.split('|').filter(Boolean) : [];
  el.hidden = !list.length;
  const now = [...el.querySelectorAll<HTMLElement>('[data-card]')].map(c => c.dataset.card).join('|');
  if (now !== list.join('|')) el.innerHTML = list.map(id => `<section class="ncard" data-card="${id}"><h3 draggable="true"></h3><div class="cb"></div><i class="rs" title="${T('Boyutlandır (çift tıkla: eski boyut)', 'Resize (double-click: default size)')}"></i></section>`).join('');
  for (const id of list) {
    const card = el.querySelector<HTMLElement>(`[data-card="${id}"]`)!;
    const [w, h] = page.sizes[id] ?? [1, 0];
    card.style.gridColumn = w > 1 ? `span ${w}` : '';
    card.style.height = h ? h + 'px' : '';
    card.querySelector('h3')!.textContent = T(...CARDS[id]);
    paint(id);
  }
}

async function load(): Promise<void> {
  [frequent, terms, closed, todo, downloads] = await Promise.all([
    api.invoke<typeof frequent>('history.top'), api.invoke<typeof terms>('searches.top'), api.invoke<typeof closed>('closed.list'),
    api.invoke<Todo[]>('todos.list'), api.invoke<Download[]>('downloads.list')]);
  renderCards();
}

export async function refreshCard(event: string): Promise<void> {
  if (!on) return;
  if (event === 'todos') {
    todo = await api.invoke('todos.list');
    paint('todo');
  } else if (event === 'downloads') {
    // Progress events come many times a second; only a finished or removed file changes the card.
    const before = finished().map(d => d.id).join();
    downloads = await api.invoke('downloads.list');
    if (finished().map(d => d.id).join() !== before) paint('downloads');
  }
}

function saveSizes(sizes: Sizes): void {
  api.invoke('settings.setMany', pagePatch(settings, { sizes }));
}

/** K5: drag a card by its title to another place; pull its corner to resize it. */
function dragAndResize(el: HTMLElement): void {
  let dragging = '';
  el.addEventListener('dragstart', e => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.ncard');
    if (!card || !(e.target as HTMLElement).matches('h3')) return;
    dragging = card.dataset.card!;
    card.classList.add('moving');
    e.dataTransfer?.setData('text/plain', dragging);
  });
  el.addEventListener('dragover', e => {
    if (dragging) e.preventDefault();
  });
  el.addEventListener('drop', e => {
    e.preventDefault();
    const over = (e.target as HTMLElement).closest<HTMLElement>('.ncard')?.dataset.card;
    const list = currentPage(settings).cards.split('|').filter(Boolean);
    if (dragging && over) api.invoke('settings.setMany', pagePatch(settings, { cards: dropCard(list, dragging, over) }));
  });
  el.addEventListener('dragend', () => {
    dragging = '';
    el.querySelectorAll('.moving').forEach(c => c.classList.remove('moving'));
  });
  el.addEventListener('dblclick', e => {
    const id = (e.target as HTMLElement).closest('.rs')?.closest<HTMLElement>('.ncard')?.dataset.card;
    if (!id) return;
    const sizes = { ...currentPage(settings).sizes };
    delete sizes[id];
    saveSizes(sizes);
  });
  el.addEventListener('pointerdown', e => {
    const handle = (e.target as HTMLElement).closest<HTMLElement>('.rs');
    const card = handle?.closest<HTMLElement>('.ncard');
    if (!handle || !card) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const col = (Number(settings['newtab.cardWidth']) || 280) + 14;
    const start = { x: e.clientX, y: e.clientY, w: card.offsetWidth, h: card.offsetHeight };
    let size: [number, number] = [1, 0];
    const move = (m: PointerEvent) => {
      // Zoom on the page (K8) scales the pointer's distance too.
      const z = Number(getComputedStyle($('main')).zoom) || 1;
      const w = Math.min(3, Math.max(1, Math.round((start.w + (m.clientX - start.x) / z + 14) / col)));
      const h = Math.min(700, Math.max(110, Math.round((start.h + (m.clientY - start.y) / z) / 10) * 10));
      size = [w, h];
      card.style.gridColumn = w > 1 ? `span ${w}` : '';
      card.style.height = h + 'px';
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      if (size[1]) saveSizes({ ...parseSizes(currentPage(settings).sizes), [card.dataset.card!]: size });
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
}

export function initCards(): void {
  on = true;
  load();
  dragAndResize($('#cards'));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load());
  const el = $('#cards');
  el.addEventListener('submit', e => {
    e.preventDefault();
    const i = $<HTMLInputElement>('#todo-new');
    const text = i.value;
    i.value = '';
    api.invoke('todos.add', text);
  });
  el.addEventListener('change', e => {
    const id = (e.target as HTMLElement).dataset.todo;
    if (id) api.invoke('todos.toggle', id);
  });
  el.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.hide) api.invoke('settings.set', 'newtab.frequentHidden', [...hiddenHosts(), d.hide].slice(-40).join(',').slice(-2048));
    else if (d.pin) api.invoke('tiles.add', name(d.pin), d.pin, '', '', currentPage(settings).id);
    else if (d.term) {
      await api.invoke('searches.remove', d.term);
      load();
    } else if (d.session !== undefined) {
      await api.invoke('closed.session');
      load();
    } else if (d.todorm) api.invoke('todos.remove', d.todorm);
    else if (d.tododone !== undefined) api.invoke('todos.remove');
    else if (d.open) api.invoke('downloads.open', d.open);
    else if (d.show) api.invoke('downloads.show', d.show);
  });
}
