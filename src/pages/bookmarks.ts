import { api, boot, onSettings, onEvent, L, esc, $, hostOf } from './common';
import { icon } from '../shared/icons';
import type { Bookmark } from '../shared/types';

$('.sicon').innerHTML = icon('search');
const list = $('#list');
const q = $<HTMLInputElement>('#q');
let items: Bookmark[] = [];
let editingId = '';

function render(): void {
  if (!items.length) {
    list.innerHTML = `<div class="empty">${esc(L(q.value ? 'noResults' : 'empty'))}</div>`;
    return;
  }
  list.innerHTML = `<div class="card">${items.map(b => editingId === b.id ? `
    <div class="list-row" data-id="${esc(b.id)}">
      <div class="main" style="display:flex;gap:8px">
        <input class="e-title" value="${esc(b.title)}" placeholder="${esc(L('title'))}" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg)" />
        <input class="e-url" value="${esc(b.url)}" placeholder="${esc(L('address'))}" style="flex:2;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg)" />
      </div>
      <button class="btn primary" data-save="${esc(b.id)}">${esc(L('save'))}</button>
    </div>` : `
    <div class="list-row" data-id="${esc(b.id)}" draggable="true">
      <img class="fav" src="https://${esc(hostOf(b.url))}/favicon.ico" alt="" />
      <div class="main"><div class="t" data-open="${esc(b.url)}">${esc(b.title)}</div><div class="u">${esc(b.url)}</div></div>
      <button class="icon-btn" data-edit="${esc(b.id)}" title="${esc(L('edit'))}">${icon('edit')}</button>
      <button class="icon-btn" data-del="${esc(b.id)}" title="${esc(L('delete'))}">${icon('trash')}</button>
    </div>`).join('')}</div>`;
  list.querySelectorAll('img.fav').forEach(img => img.addEventListener('error', () => ((img as HTMLImageElement).style.visibility = 'hidden')));
}

async function load(): Promise<void> {
  items = await api.invoke<Bookmark[]>('bookmarks.list', q.value);
  render();
}

list.addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const open = t.closest<HTMLElement>('[data-open]');
  if (open) return void api.invoke('nav.open', open.dataset.open, (e as MouseEvent).ctrlKey);
  const del = t.closest<HTMLElement>('[data-del]');
  if (del) return void api.invoke('bookmarks.remove', del.dataset.del);
  const ed = t.closest<HTMLElement>('[data-edit]');
  if (ed) {
    editingId = ed.dataset.edit!;
    return render();
  }
  const save = t.closest<HTMLElement>('[data-save]');
  if (save) {
    const row = save.closest('.list-row')!;
    await api.invoke('bookmarks.update', save.dataset.save, {
      title: (row.querySelector('.e-title') as HTMLInputElement).value,
      url: (row.querySelector('.e-url') as HTMLInputElement).value,
    });
    editingId = '';
  }
});

// drag to reorder (only when not filtering)
let dragId = '';
list.addEventListener('dragstart', e => {
  dragId = (e.target as HTMLElement).closest<HTMLElement>('.list-row')?.dataset.id ?? '';
});
list.addEventListener('dragover', e => {
  if (dragId && !q.value) e.preventDefault();
});
list.addEventListener('drop', e => {
  const over = (e.target as HTMLElement).closest<HTMLElement>('.list-row');
  if (!over || !dragId) return;
  const idx = items.findIndex(b => b.id === over.dataset.id);
  api.invoke('bookmarks.move', dragId, idx);
  dragId = '';
});

q.addEventListener('input', load);
onEvent(name => name === 'bookmarks' && load());
onSettings(() => {
  document.title = L('bookmarks');
  render();
});
boot().then(load);
