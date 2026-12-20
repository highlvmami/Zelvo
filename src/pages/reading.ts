import { api, boot, onSettings, L, lang, $, esc, dayLabel } from './common';
import { icon } from '../shared/icons';

interface Item { url: string; title: string; ts: number; read: boolean; tag?: string }
let tagFilter = '';

// E1: the reading list.
let items: Item[] = [];

function render(): void {
  const tr = lang === 'tr';
  const tags = [...new Set(items.map(x => x.tag).filter(Boolean))] as string[];
  const shown = tagFilter ? items.filter(x => x.tag === tagFilter) : items;
  $('#tags').innerHTML = tags.length ? `<button class="btn${tagFilter ? ' ghost' : ''}" data-tag="">${tr ? 'Hepsi' : 'All'}</button> ${tags.map(t => `<button class="btn${tagFilter === t ? '' : ' ghost'}" data-tag="${esc(t)}">${esc(t)}</button>`).join(' ')}` : '';
  document.title = $('#h').textContent = tr ? 'Okuma listesi' : 'Reading list';
  $('#list').innerHTML = shown.length ? `<div class="card">${shown.map(x => `<div class="list-row" data-url="${esc(x.url)}">
    <div class="main"><div class="t" data-open style="${x.read ? 'opacity:.55' : ''}">${esc(x.title)}</div><div class="u">${esc(x.url)} · ${esc(dayLabel(x.ts))}</div></div>
    <input class="tagbox" data-tagbox maxlength="24" placeholder="${tr ? 'etiket' : 'tag'}" value="${esc(x.tag ?? '')}" style="width:96px" />
    <button class="btn ghost" data-read>${x.read ? (tr ? 'Okunmadı yap' : 'Mark unread') : (tr ? 'Okudum' : 'Mark read')}</button>
    <button class="icon-btn" data-remove title="${esc(L('delete'))}">${icon('trash')}</button></div>`).join('')}</div>`
    : `<div class="empty">${tr ? 'Liste boş. Bir sayfada sağ tık → Sayfa araçları → Okuma listesine ekle.' : 'Nothing here. Right-click a page → Page tools → Add to reading list.'}</div>`;
}

async function load(): Promise<void> {
  items = await api.invoke<Item[]>('reading.list');
  render();
}

$('#tags').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tag]');
  if (!b) return;
  tagFilter = b.dataset.tag ?? '';
  render();
});
$('#list').addEventListener('change', async e => {
  const t = e.target as HTMLInputElement;
  const url = t.closest<HTMLElement>('[data-url]')?.dataset.url;
  if (!url || !t.matches('[data-tagbox]')) return;
  await api.invoke('reading.tag', url, t.value);
  await load();
});
$('#list').addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const url = t.closest<HTMLElement>('[data-url]')?.dataset.url;
  if (!url) return;
  if (t.closest('[data-open]')) return void api.invoke('nav.open', url, false);
  if (t.closest('[data-read]')) await api.invoke('reading.toggle', url);
  else if (t.closest('[data-remove]')) await api.invoke('reading.remove', url);
  else return;
  await load();
});
onSettings(render);
(async () => {
  await boot();
  await load();
})();
