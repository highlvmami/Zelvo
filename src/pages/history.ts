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
  const day = dayBox.value ? new Date(dayBox.value + 'T12:00').getTime() : 0;
  const more = await api.invoke<HistoryEntry[]>('history.list', q.value, items.length, day);
  if (more.length < 200) done = true;
  items = items.concat(more);
  render();
}

// E4-E6: one day, the last hour, and the most visited sites.
const tools = document.createElement('div');
tools.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px';
tools.innerHTML = '<input type="date" id="day" class="btn" /><button class="btn" id="hour"></button><button class="btn" id="top"></button><button class="btn" id="srch"></button>';
list.before(tools);
const dayBox = tools.querySelector<HTMLInputElement>('#day')!;
dayBox.addEventListener('change', () => load());
tools.querySelector('#hour')!.addEventListener('click', async () => {
  if (!confirm(lang === 'tr' ? 'Son 1 saatlik geçmiş silinsin mi?' : 'Delete the last hour of history?')) return;
  await api.invoke('history.clear', Date.now() - 3_600_000);
  load();
});
tools.querySelector('#top')!.addEventListener('click', async () => {
  const sites = await api.invoke<{ url: string; title: string; score: number }[]>('history.top');
  done = true;
  list.innerHTML = sites.length ? `<div class="card">${sites.map((s, i) => `<div class="list-row"><span class="time">${i + 1}</span><div class="main"><div class="t" data-open="${esc(s.url)}">${esc(s.title || s.url)}</div><div class="u">${esc(s.url)} · ${s.score} ${lang === 'tr' ? 'ziyaret' : 'visits'}</div></div></div>`).join('')}</div>` : `<div class="empty">${esc(L('empty'))}</div>`;
});
// C3: what was searched on Google, most often first.
tools.querySelector('#srch')!.addEventListener('click', async () => {
  const terms = await api.invoke<{ q: string; n: number }[]>('searches.top');
  done = true;
  const tr = lang === 'tr';
  list.innerHTML = terms.length
    ? `<div class="card"><div class="list-row"><div class="main"><div class="u">${tr ? 'Bu bilgisayarda tutulur. Gizli sekmeler kaydedilmez.' : 'Kept on this computer. Private tabs are not saved.'}</div></div><button class="btn ghost danger" data-sclear>${tr ? 'Hepsini sil' : 'Delete all'}</button></div>${terms.map(s => `<div class="list-row" data-q="${esc(s.q)}"><div class="main"><div class="t" data-search>${esc(s.q)}</div><div class="u">${s.n} ${tr ? 'kez' : 'times'}</div></div><button class="icon-btn" data-sremove>${icon('trash')}</button></div>`).join('')}</div>`
    : `<div class="empty">${esc(L('empty'))}</div>`;
});
list.addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const row = t.closest<HTMLElement>('[data-q]');
  if (t.closest('[data-search]') && row) return void api.invoke('nav.open', 'https://www.google.com/search?q=' + encodeURIComponent(row.dataset.q!), false);
  if (t.closest('[data-sremove]') && row) {
    await api.invoke('searches.remove', row.dataset.q);
    return void tools.querySelector<HTMLElement>('#srch')!.click();
  }
  if (t.closest('[data-sclear]') && confirm(lang === 'tr' ? 'Arama geçmişi silinsin mi?' : 'Delete the search history?')) {
    await api.invoke('searches.clear');
    tools.querySelector<HTMLElement>('#srch')!.click();
  }
});
onSettings(() => {
  tools.querySelector('#srch')!.textContent = lang === 'tr' ? 'Aramalarım' : 'My searches';
  tools.querySelector('#hour')!.textContent = lang === 'tr' ? 'Son 1 saati sil' : 'Delete last hour';
  tools.querySelector('#top')!.textContent = lang === 'tr' ? 'En çok ziyaret edilenler' : 'Most visited';
});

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
