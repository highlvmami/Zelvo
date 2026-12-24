import { api, boot, onSettings, onEvent, lang, L, esc, $, hostOf } from './common';
import { icon } from '../shared/icons';
import type { Bookmark } from '../shared/types';

$('.sicon').innerHTML = icon('search');
const list = $('#list');
const q = $<HTMLInputElement>('#q');
let items: Bookmark[] = [];
let editingId = '';
// B4: only bookmarks that carry all of the chosen tags are listed.
const chosen = new Set<string>();
const tagRow = document.createElement('div');
tagRow.className = 'tagrow';
list.before(tagRow);
const shown = () => items.filter(b => [...chosen].every(t => b.tags?.includes(t)));

function renderTags(): void {
  const count = new Map<string, number>();
  for (const b of items) for (const t of b.tags ?? []) count.set(t, (count.get(t) ?? 0) + 1);
  for (const t of chosen) if (!count.has(t) && !q.value) chosen.delete(t);
  tagRow.hidden = !count.size && !chosen.size;
  tagRow.innerHTML = `<button class="btn${chosen.size ? ' ghost' : ''}" data-tag="">${lang === 'tr' ? 'Hepsi' : 'All'}</button>` + [...new Set([...chosen, ...count.keys()])].sort((a, b) => a.localeCompare(b, 'tr'))
    .map(t => `<button class="btn${chosen.has(t) ? ' primary' : ' ghost'}" data-tag="${esc(t)}">#${esc(t)} <small>${count.get(t) ?? 0}</small></button>`).join('');
}
tagRow.addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tag]')?.dataset.tag;
  if (t === undefined) return;
  pickTag(t);
});
function pickTag(t: string): void {
  if (!t) chosen.clear();
  else if (!chosen.delete(t)) chosen.add(t);
  render();
}

function render(): void {
  renderTags();
  const rows = shown();
  if (!rows.length) {
    list.innerHTML = `<div class="empty">${esc(L(q.value || chosen.size ? 'noResults' : 'empty'))}</div>`;
    return;
  }
  list.innerHTML = `<div class="card">${rows.map(b => editingId === b.id ? `
    <div class="list-row" data-id="${esc(b.id)}">
      <div class="main" style="display:flex;gap:8px">
        <input class="e-title" value="${esc(b.title)}" placeholder="${esc(L('title'))}" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg)" />
        <input class="e-url" value="${esc(b.url)}" placeholder="${esc(L('address'))}" style="flex:2;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg)" />
        <input class="e-tags" value="${esc((b.tags ?? []).join(', '))}" placeholder="${lang === 'tr' ? 'Etiketler: okul, tarif' : 'Tags: school, recipes'}" style="flex:1;min-width:0;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg)" />
      </div>
      <button class="btn primary" data-save="${esc(b.id)}">${esc(L('save'))}</button>
    </div>` : `
    <div class="list-row" data-id="${esc(b.id)}" draggable="true">
      <img class="fav" src="https://${esc(hostOf(b.url))}/favicon.ico" alt="" />
      <div class="main"><div class="t" data-open="${esc(b.url)}">${esc(b.title)}</div><div class="u">${esc(b.url)}</div></div>
      ${(b.tags ?? []).map(t => `<button class="tag" data-pick="${esc(t)}">#${esc(t)}</button>`).join('')}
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
  const pick = t.closest<HTMLElement>('[data-pick]');
  if (pick) return pickTag(pick.dataset.pick!);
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
      tags: (row.querySelector('.e-tags') as HTMLInputElement).value.split(','),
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
  if (dragId && !q.value && !chosen.size) e.preventDefault();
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
