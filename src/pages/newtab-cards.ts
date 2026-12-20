import { api, settings, esc, $, hostOf } from './common';
import { icon } from '../shared/icons';
import { CARDS, parseCards } from '../shared/newtab';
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
const rows = () => Number(settings['newtab.cardRows']) || 5;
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
  el.innerHTML = BODY[id]();
  el.querySelectorAll('img').forEach(i => i.addEventListener('error', () => i.remove()));
  if (!keep) return;
  const i = $<HTMLInputElement>('#todo-new');
  i.value = keep.v;
  if (keep.f) i.focus();
}

export function renderCards(): void {
  const el = $('#cards');
  const list = on && settings['newtab.simple'] !== true ? parseCards(settings['newtab.cards']) : [];
  el.hidden = !list.length;
  const now = [...el.querySelectorAll<HTMLElement>('[data-card]')].map(c => c.dataset.card).join('|');
  if (now !== list.join('|')) el.innerHTML = list.map(id => `<section class="ncard" data-card="${id}"><h3></h3><div class="cb"></div></section>`).join('');
  for (const id of list) {
    el.querySelector(`[data-card="${id}"] h3`)!.textContent = T(...CARDS[id]);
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

export function initCards(): void {
  on = true;
  load();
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
    else if (d.pin) api.invoke('tiles.add', name(d.pin), d.pin, '', '');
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
