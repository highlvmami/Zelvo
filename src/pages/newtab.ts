import { api, boot, onSettings, onEvent, settings, L, esc, $, hostOf } from './common';
import { applyBackground, type BgPool } from '../shared/background';
import { icon } from '../shared/icons';
import { resolveInput } from '../shared/url';
import { filtersFromSettings } from '../shared/search';

interface Tile { id: string; title: string; url: string }

$('.sicon').innerHTML = icon('search', 20);
const seed = Math.random();
let pool: BgPool | undefined;
let tiles: Tile[] = [];
let editing: Tile | null = null;

function paintBg(): void {
  applyBackground($('#bg'), settings, pool, seed);
}

function renderTiles(): void {
  const el = $('#tiles');
  el.hidden = settings['newtab.showTiles'] === false;
  el.innerHTML = tiles.map(t => {
    const host = hostOf(t.url);
    const letter = esc((t.title || host || '?').trim().charAt(0).toUpperCase());
    const img = /^https?:/.test(t.url) ? `<img src="https://${esc(host)}/favicon.ico" alt="" />` : '';
    return `<a class="tile" href="${esc(t.url)}" draggable="true" data-id="${esc(t.id)}" title="${esc(t.title)}\n${esc(t.url)}">
      <button class="icon-btn tm" data-edit="${esc(t.id)}">${icon('edit', 14)}</button>
      <span class="ti">${img || letter}</span><span class="tt">${esc(t.title || host)}</span></a>`;
  }).join('') + (tiles.length < 24 ? `<button class="tile add" id="add-tile" title="${esc(L('addTile'))}">${icon('plus', 22)}</button>` : '');
  el.querySelectorAll<HTMLImageElement>('.ti img').forEach(img => img.addEventListener('error', () => {
    const t = img.closest('.tile')!.querySelector('.tt')!.textContent ?? '?';
    img.replaceWith(document.createTextNode(t.charAt(0).toUpperCase()));
  }));
}

// A private tab's start page says what is and is not hidden.
function showPrivate(): void {
  const tr = settings['general.language'] !== 'en';
  document.body.classList.add('private');
  document.title = tr ? 'Gizli sekme' : 'Private tab';
  const box = document.createElement('div');
  box.className = 'private-note';
  box.innerHTML = tr
    ? '<h1>Gizli sekmedesin</h1><p>Geçmiş, çerezler, önbellek ve oturum kaydedilmez. Son gizli sekme kapanınca silinir.</p><p>İndirdiğin dosyalar ve eklediğin yer imleri kalır. Ziyaret ettiğin siteler, internet sağlayıcın ve ağ yöneticin seni yine görebilir.</p>'
    : '<h1>You are in a private tab</h1><p>History, cookies, cache and session are not saved. They are erased when the last private tab closes.</p><p>Downloaded files and bookmarks stay. Websites, your internet provider and network administrator can still see you.</p>';
  $('#search').before(box);
}

async function loadTiles(): Promise<void> {
  tiles = await api.invoke<Tile[]>('tiles.list');
  renderTiles();
}

const dlg = $<HTMLDialogElement>('#tile-dlg');
function openDialog(t: Tile | null): void {
  editing = t;
  $<HTMLInputElement>('#t-title').value = t?.title ?? '';
  $<HTMLInputElement>('#t-url').value = t?.url ?? '';
  dlg.showModal();
}
dlg.addEventListener('close', async () => {
  if (dlg.returnValue !== 'ok') return;
  const title = $<HTMLInputElement>('#t-title').value.trim();
  const url = $<HTMLInputElement>('#t-url').value.trim();
  if (!url) return;
  if (editing) await api.invoke('tiles.update', editing.id, title, url);
  else await api.invoke('tiles.add', title, url);
});

$('#tiles').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const ed = t.closest<HTMLElement>('[data-edit]');
  if (ed) {
    e.preventDefault();
    const tile = tiles.find(x => x.id === ed.dataset.edit)!;
    // Shift+click removes, plain click edits
    if ((e as MouseEvent).shiftKey) api.invoke('tiles.remove', tile.id);
    else openDialog(tile);
    return;
  }
  if (t.closest('#add-tile')) openDialog(null);
});
$('#tiles').addEventListener('contextmenu', e => {
  const tile = (e.target as HTMLElement).closest<HTMLElement>('.tile[data-id]');
  if (!tile) return;
  e.preventDefault();
  if (confirm(L('delete') + '?')) api.invoke('tiles.remove', tile.dataset.id);
});

// drag to reorder (B6 on the new tab page)
let dragId = '';
$('#tiles').addEventListener('dragstart', e => {
  const tile = (e.target as HTMLElement).closest<HTMLElement>('.tile[data-id]');
  if (!tile) return;
  dragId = tile.dataset.id!;
  tile.classList.add('dragging');
});
$('#tiles').addEventListener('dragover', e => {
  if (dragId) e.preventDefault();
});
$('#tiles').addEventListener('drop', e => {
  e.preventDefault();
  const over = (e.target as HTMLElement).closest<HTMLElement>('.tile[data-id]');
  if (over && dragId && over.dataset.id !== dragId) api.invoke('tiles.move', dragId, tiles.findIndex(t => t.id === over.dataset.id));
  dragId = '';
});
$('#tiles').addEventListener('dragend', () => {
  dragId = '';
  renderTiles();
});

onSettings(() => {
  paintBg();
  renderTiles();
});
onEvent(name => name === 'tiles' && loadTiles());
$('#search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $<HTMLInputElement>('#q').value.trim();
  if (q) location.href = resolveInput(q, filtersFromSettings(settings)).url;
});
(async () => {
  await boot();
  if (await api.invoke<boolean>('page.private')) showPrivate();
  pool = await api.invoke<BgPool>('bg.pool');
  paintBg();
  loadTiles();
})();
