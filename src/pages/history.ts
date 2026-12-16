import { api, boot, onSettings, L, esc, $, dayLabel, timeLabel, hostOf, settings, lang } from './common';
import { icon } from '../shared/icons';
import type { HistoryEntry } from '../shared/types';

$('.sicon').innerHTML = icon('search');
const list = $('#list');
const q = $<HTMLInputElement>('#q');
let items: HistoryEntry[] = [];
let loadingMore = false;
let done = false;
let contentMode = false;
interface PageHit { url: string; title: string; snippet: string; ts: number }
let pageHits: PageHit[] = [];

function mark(text: string, query: string): string {
  let out = esc(text);
  for (const w of query.split(/\s+/).filter(x => x.length >= 2)) {
    const re = new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    out = out.replace(re, '<mark>$1</mark>');
  }
  return out;
}

function renderPages(): void {
  if (!q.value.trim()) {
    list.innerHTML = `<div class="empty">${lang === 'tr' ? 'Ziyaret ettiğiniz sayfaların içeriğinde aramak için yazın.' : 'Type to search inside the pages you visited.'}</div>`;
    return;
  }
  if (!pageHits.length) {
    list.innerHTML = `<div class="empty">${esc(L('noResults'))}</div>`;
    return;
  }
  list.innerHTML = `<div class="card">${pageHits.map(h => `
    <div class="list-row page-hit">
      <img class="fav" src="https://${esc(hostOf(h.url))}/favicon.ico" alt="" />
      <div class="main"><div class="t" data-open="${esc(h.url)}">${esc(h.title)}</div><div class="snip">${mark(h.snippet, q.value)}</div><div class="u">${esc(h.url)} · ${esc(dayLabel(h.ts))}</div></div>
    </div>`).join('')}</div>`;
  list.querySelectorAll('img.fav').forEach(img => img.addEventListener('error', () => ((img as HTMLImageElement).style.visibility = 'hidden')));
}

function render(): void {
  if (!items.length) {
    list.innerHTML = `<div class="empty">${esc(L(q.value ? 'noResults' : 'empty'))}</div>`;
    return;
  }
  const groups = new Map<string, HistoryEntry[]>();
  for (const e of items) {
    const k = dayLabel(e.visitedAt);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }
  list.innerHTML = [...groups].map(([day, rows]) => `<div class="group-title">${esc(day)}</div><div class="card">${rows.map(e => `
    <div class="list-row" data-id="${e.id}">
      <span class="time">${esc(timeLabel(e.visitedAt))}</span>
      <img class="fav" src="https://${esc(hostOf(e.url))}/favicon.ico" alt="" />
      <div class="main"><div class="t" data-open="${esc(e.url)}">${esc(e.title)}</div><div class="u">${esc(e.url)}</div></div>
      <button class="icon-btn" data-del="${e.id}" title="${esc(L('delete'))}">${icon('trash')}</button>
    </div>`).join('')}</div>`).join('');
  list.querySelectorAll('img.fav').forEach(img => img.addEventListener('error', () => ((img as HTMLImageElement).style.visibility = 'hidden')));
}

async function load(reset = true): Promise<void> {
  if (contentMode) {
    if (!reset) return;
    pageHits = q.value.trim() ? await api.invoke<PageHit[]>('history.fulltext', q.value) : [];
    done = true;
    return renderPages();
  }
  if (reset) {
    items = [];
    done = false;
  }
  const more = await api.invoke<HistoryEntry[]>('history.list', q.value, items.length);
  if (more.length < 200) done = true;
  items = items.concat(more);
  render();
}

list.addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const open = t.closest<HTMLElement>('[data-open]');
  if (open) return void api.invoke('nav.open', open.dataset.open, (e as MouseEvent).ctrlKey);
  const del = t.closest<HTMLElement>('[data-del]');
  if (del) {
    await api.invoke('history.remove', Number(del.dataset.del));
    items = items.filter(x => x.id !== Number(del.dataset.del));
    render();
  }
});
list.addEventListener('auxclick', e => {
  const open = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
  if (open && e.button === 1) api.invoke('nav.open', open.dataset.open, true);
});
q.addEventListener('input', () => load());
window.addEventListener('scroll', async () => {
  if (done || loadingMore) return;
  if (window.innerHeight + window.scrollY > document.body.scrollHeight - 400) {
    loadingMore = true;
    await load(false);
    loadingMore = false;
  }
});

onSettings(() => {
  document.title = L('history');
  const ft = settings['history.fullText'] !== false;
  if (!ft) contentMode = false;
  $('#actions').innerHTML = (ft ? `<label class="toggle-chip"><input type="checkbox" id="content-mode" ${contentMode ? 'checked' : ''} /> ${lang === 'tr' ? 'Sayfa içeriğinde ara' : 'Search page content'}</label>` : '') +
    `<button class="btn danger" id="clear">${icon('trash')} ${esc(L('clearAll'))}</button>`;
  document.getElementById('content-mode')?.addEventListener('change', e => {
    contentMode = (e.target as HTMLInputElement).checked;
    load();
  });
  $('#clear').addEventListener('click', async () => {
    if (!confirm(L('clearAll') + '?')) return;
    await api.invoke('history.clear');
    load();
  });
  render();
});
boot().then(() => load());
