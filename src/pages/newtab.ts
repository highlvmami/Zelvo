import { api, boot, onSettings, onEvent, settings, L, esc, $, hostOf } from './common';
import { applyBackground, pickBackground, type BgPool } from '../shared/background';
import { applyEffect } from './newtab-effects';
import { currentPage, parsePages } from '../shared/newtab';
import { paletteFrom } from '../shared/looks';
import { icon } from '../shared/icons';
import { initCards, renderCards, refreshCard } from './newtab-cards';
import { initDrawer } from './newtab-drawer';
import { resolveInput } from '../shared/url';
import { filtersFromSettings, parseCustomModes } from '../shared/search';

interface Tile { id: string; title: string; url: string; folder?: string; icon?: string; page?: string }
let pickedIcon = '';

$('.sicon').innerHTML = icon('search', 20);
const seed = Math.random();
let pool: BgPool | undefined;
let tiles: Tile[] = [];
let editing: Tile | null = null;

// B3: the slideshow moves on while the page stays open.
let slideAt = '';
setInterval(() => {
  if (document.hidden || settings['background.rotate'] !== 'slide') return;
  const id = pickBackground(settings, pool).id;
  if (id !== slideAt) {
    slideAt = id;
    paintBg();
  }
}, 1000);

function paintBg(): void {
  applyBackground($('#bg'), settings, pool, seed);
  applyEffect($('#bg'), settings);
  if (settings['background.autoColor'] === true && !document.body.classList.contains('private')) autoColor();
}

// K2: the interface takes the colours of the picture on the screen.
const palettes = new Map<string, Record<string, string | boolean>>();
async function autoColor(): Promise<void> {
  const pick = pickBackground(settings, pool, seed);
  if (pick.kind === 'none' || !pick.id || /\.(mp4|webm|ogv|mov)$/i.test(pick.id)) return;
  const key = pick.kind + ':' + pick.id;
  let want = palettes.get(key);
  if (!want) {
    const data = await api.invoke<string>('bg.data', pick.kind, pick.id);
    if (!data) return;
    const img = new Image();
    img.src = data;
    try {
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = cv.height = 48;
      const c = cv.getContext('2d', { willReadFrequently: true })!;
      c.drawImage(img, 0, 0, 48, 48);
      const p = paletteFrom(c.getImageData(0, 0, 48, 48).data);
      want = { 'appearance.customColors': true, 'appearance.theme': p.dark ? 'dark' : 'light', 'appearance.accent': p.accent, 'appearance.colorFrame': p.frame, 'appearance.colorTab': p.tab, 'appearance.colorPanel': p.panel, 'appearance.colorText': p.text };
    } catch {
      return;
    }
    palettes.set(key, want);
  }
  if (Object.entries(want).some(([k, v]) => settings[k] !== v)) api.invoke('settings.setMany', want);
}

/** K6: the page on screen; a tile of a page that is gone belongs to the first page. */
const pageId = () => currentPage(settings).id;
const onPage = (t: Tile) => {
  const ids = parsePages(settings['newtab.pages']).map(p => p.id);
  return (t.page && ids.includes(t.page) ? t.page : '') === pageId();
};

function renderPages(): void {
  const el = $('#pages');
  const pages = parsePages(settings['newtab.pages']);
  el.hidden = !pages.length || settings['newtab.simple'] === true || document.body.classList.contains('private');
  const cur = pageId();
  const first = String(settings['general.language']) === 'en' ? 'Home' : 'Ana sayfa';
  el.innerHTML = [{ id: '', name: first }, ...pages].map(p => `<button class="chip${p.id === cur ? ' on' : ''}" data-page="${esc(p.id)}">${esc(p.name)}</button>`).join('');
}
$('#pages').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-page]');
  if (b) api.invoke('settings.set', 'newtab.page', b.dataset.page);
});

const FONTS: Record<string, string> = { arial: 'Arial, sans-serif', verdana: 'Verdana, sans-serif', trebuchet: '"Trebuchet MS", sans-serif', georgia: 'Georgia, serif', consolas: 'Consolas, monospace', comic: '"Comic Sans MS", cursive', impact: 'Impact, sans-serif', script: '"Segoe Script", cursive' };
/** K8: font, size and colour of the new tab page. */
function applyText(): void {
  const main = $('main');
  main.style.fontFamily = FONTS[String(settings['newtab.font'])] ?? '';
  const z = (Number(settings['newtab.textSize']) || 100) / 100;
  main.style.zoom = String(z);
  // Widths given in vw would grow with the zoom and push the page sideways.
  main.style.setProperty('--z', String(z));
  const own = settings['newtab.ownText'] === true;
  main.style.setProperty('--text', own ? String(settings['newtab.textColor']) : '');
  main.style.color = own ? String(settings['newtab.textColor']) : '';
  main.classList.toggle('own-text', own);
}

function tileHtml(t: Tile): string {
  const host = hostOf(t.url);
  const letter = esc((t.title || host || '?').trim().charAt(0).toUpperCase());
  // T2: the site's large touch icon first, its favicon as the fallback.
  const img = t.icon ? `<img src="${esc(t.icon)}" alt="" />` : /^https?:/.test(t.url) ? `<img src="https://${esc(host)}/apple-touch-icon.png" data-alt="https://${esc(host)}/favicon.ico" alt="" />` : '';
  return `<a class="tile" href="${esc(t.url)}" draggable="true" data-id="${esc(t.id)}" title="${esc(t.title)}\n${esc(t.url)}">
    <button class="icon-btn tm" data-edit="${esc(t.id)}">${icon('edit', 14)}</button>
    <span class="ti">${img || letter}</span><span class="tt">${esc(t.title || host)}</span></a>`;
}

function fallbackIcons(root: HTMLElement): void {
  root.querySelectorAll<HTMLImageElement>('.ti img').forEach(img => img.addEventListener('error', () => {
    if (img.dataset.alt) {
      img.src = img.dataset.alt;
      delete img.dataset.alt;
      img.classList.add('small');
      return;
    }
    const t = img.closest('.tile')!.querySelector('.tt')!.textContent ?? '?';
    img.replaceWith(document.createTextNode(t.charAt(0).toUpperCase()));
  }));
}

function renderTiles(): void {
  const el = $('#tiles');
  el.hidden = settings['newtab.showTiles'] === false;
  el.className = `size-${settings['newtab.tileSize'] || 'medium'} shape-${settings['newtab.tileShape'] || 'card'}${settings['newtab.tileTitles'] === false ? ' no-titles' : ''}`;
  const cols = Number(settings['newtab.tileColumns']) || 0;
  el.style.gridTemplateColumns = cols ? `repeat(${cols}, ${({ small: 86, large: 132 } as Record<string, number>)[String(settings['newtab.tileSize'])] ?? 104}px)` : '';
  el.style.width = cols ? 'auto' : '';
  const here = tiles.filter(onPage);
  const folders = [...new Set(here.map(t => t.folder).filter(Boolean))] as string[];
  el.innerHTML = here.filter(t => !t.folder).map(tileHtml).join('')
    + folders.map(f => `<button class="tile folder" data-folder="${esc(f)}"><span class="ti">${icon('folder', 22)}</span><span class="tt">${esc(f)}</span></button>`).join('')
    + (tiles.length < 24 ? `<button class="tile add" id="add-tile" title="${esc(L('addTile'))}">${icon('plus', 22)}</button>` : '');
  fallbackIcons(el);
  const open = $<HTMLDialogElement>('#folder-dlg');
  if (open.open) openFolder($('#folder-name').textContent!);
}

function openFolder(name: string): void {
  const dlg = $<HTMLDialogElement>('#folder-dlg');
  const list = tiles.filter(t => t.folder === name && onPage(t));
  if (!list.length) return dlg.close();
  $('#folder-name').textContent = name;
  $('#folder-tiles').innerHTML = list.map(tileHtml).join('');
  fallbackIcons($('#folder-tiles'));
  if (!dlg.open) dlg.showModal();
}

/** T1: greeting, logo size, search width and placement. */
function applyLayout(): void {
  document.body.classList.toggle('sharing', settings['privacy.shareMode'] === true);
  const greeting = $('#greeting');
  greeting.textContent = String(settings['newtab.greeting'] || '');
  greeting.hidden = !greeting.textContent;
  const logo = Number(settings['newtab.logoSize'] ?? 84);
  const img = $('.logo');
  img.hidden = !logo;
  img.style.width = img.style.height = logo + 'px';
  $('#search').style.width = `min(${Number(settings['newtab.searchWidth'] || 640)}px, calc(86vw / var(--z, 1)))`;
  document.body.classList.toggle('layout-top', settings['newtab.position'] === 'top');
  $('#search').style.borderRadius = ({ soft: '16px', square: '4px' } as Record<string, string>)[String(settings['newtab.searchShape'])] ?? '';
  document.body.style.setProperty('--card-alpha', `${Number(settings['newtab.cardOpacity'] ?? 80)}%`);
  document.body.style.setProperty('--card-w', `${Number(settings['newtab.cardWidth'] ?? 280)}px`);
  renderModes();
}

/** N5: one click changes the search mode (the same setting as the filter menu). */
function renderModes(): void {
  const el = $('#modes');
  el.hidden = settings['newtab.modePicker'] === false || settings['newtab.simple'] === true;
  const tr = settings['general.language'] !== 'en';
  const list: [string, string][] = [['none', tr ? 'Genel' : 'General'], ['lesson', tr ? 'Okul' : 'School'], ['work', tr ? 'İş' : 'Work'],
    ...Object.keys(parseCustomModes(String(settings['search.custom'] || ''))).map(n => ['c:' + n, n] as [string, string])];
  const cur = String(settings['search.mode'] || 'none');
  el.innerHTML = list.map(([v, n]) => `<button class="chip${v === cur ? ' on' : ''}" data-mode="${esc(v)}">${esc(n)}</button>`).join('');
}
$('#modes').addEventListener('click', e => {
  const m = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')?.dataset.mode;
  if (!m) return;
  api.invoke('settings.set', 'search.mode', m);
  $('#q').focus();
});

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
  $<HTMLInputElement>('#t-folder').value = t?.folder ?? '';
  $<HTMLInputElement>('#t-folder').placeholder = settings['general.language'] === 'en' ? 'Folder (optional)' : 'Klasör (isteğe bağlı)';
  pickedIcon = '';
  $<HTMLInputElement>('#t-icon').value = '';
  const tr = settings['general.language'] !== 'en';
  $('#t-icon-label').textContent = tr ? 'Kendi simgen (isteğe bağlı)' : 'Your own icon (optional)';
  $('#t-icon-clear').textContent = tr ? 'Simgeyi kaldır' : 'Remove icon';
  $('#t-icon-clear').hidden = !t?.icon;
  dlg.showModal();
}
$('#t-icon').addEventListener('change', async () => {
  const f = $<HTMLInputElement>('#t-icon').files?.[0];
  if (!f) return;
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const side = Math.min(bmp.width, bmp.height);
  cv.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 96, 96);
  pickedIcon = cv.toDataURL('image/png');
});
$('#t-icon-clear').addEventListener('click', () => {
  pickedIcon = '-';
  $('#t-icon-clear').hidden = true;
});

// G3: a note that stays on this computer.
const note = $<HTMLTextAreaElement>('#note');
note.value = localStorage.getItem('zelvo.note') ?? '';
note.addEventListener('input', () => localStorage.setItem('zelvo.note', note.value));

// G4: 1-9 open the tiles (with Alt while typing in the search box).
addEventListener('keydown', e => {
  const n = Number(e.key);
  if (!n || e.ctrlKey || e.metaKey || dlg.open || !$('#drawer').hidden || document.body.classList.contains('private')) return;
  if (!e.altKey && (e.target as HTMLElement).closest('input, textarea')) return;
  const t = $('#tiles').querySelectorAll<HTMLAnchorElement>('a.tile')[n - 1];
  if (!t) return;
  e.preventDefault();
  location.href = t.href;
});
dlg.addEventListener('close', async () => {
  if (dlg.returnValue !== 'ok') return;
  const title = $<HTMLInputElement>('#t-title').value.trim();
  const url = $<HTMLInputElement>('#t-url').value.trim();
  if (!url) return;
  const folder = $<HTMLInputElement>('#t-folder').value;
  if (editing) await api.invoke('tiles.update', editing.id, title, url, folder, pickedIcon);
  else await api.invoke('tiles.add', title, url, folder, pickedIcon, pageId());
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
  // G1: dropping on a folder puts the tile inside it.
  const into = (e.target as HTMLElement).closest<HTMLElement>('[data-folder]');
  if (into && dragId) {
    api.invoke('tiles.folder', dragId, into.dataset.folder);
    dragId = '';
    return;
  }
  const over = (e.target as HTMLElement).closest<HTMLElement>('.tile[data-id]');
  if (over && dragId && over.dataset.id !== dragId) api.invoke('tiles.move', dragId, tiles.findIndex(t => t.id === over.dataset.id));
  dragId = '';
});
$('#tiles').addEventListener('click', e => {
  const f = (e.target as HTMLElement).closest<HTMLElement>('[data-folder]');
  if (f) openFolder(f.dataset.folder!);
});
$('#folder-dlg').addEventListener('click', e => {
  if (e.target === e.currentTarget) return $<HTMLDialogElement>('#folder-dlg').close();
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-edit]')?.dataset.edit;
  const tile = tiles.find(t => t.id === id);
  if (!tile) return;
  e.preventDefault();
  $<HTMLDialogElement>('#folder-dlg').close();
  openDialog(tile);
});
$('#tiles').addEventListener('dragend', () => {
  dragId = '';
  renderTiles();
});

onSettings(() => {
  paintBg();
  applyLayout();
  applyText();
  renderPages();
  renderTiles();
  renderCards();
  note.hidden = settings['newtab.note'] !== true || settings['newtab.simple'] === true || document.body.classList.contains('private');
  note.placeholder = settings['general.language'] === 'en' ? 'Quick note…' : 'Hızlı not…';
});
onEvent(name => {
  if (name === 'tiles') loadTiles();
  refreshCard(name);
});
$('#search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $<HTMLInputElement>('#q').value.trim();
  if (q) location.href = resolveInput(q, filtersFromSettings(settings)).url;
});
(async () => {
  await boot();
  if (await api.invoke<boolean>('page.private')) showPrivate();
  else {
    initCards();
    initDrawer();
  }
  pool = await api.invoke<BgPool>('bg.pool');
  paintBg();
  applyLayout();
  applyText();
  renderPages();
  loadTiles();
})();
