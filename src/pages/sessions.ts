import { api, boot, onSettings, onEvent, L, esc, $, dayLabel, timeLabel, hostOf } from './common';
import { icon } from '../shared/icons';
import type { SavedSession } from '../shared/types';

const list = $('#list');
let items: SavedSession[] = [];

function render(): void {
  if (!items.length) {
    list.innerHTML = `<div class="empty">${esc(L('empty'))}</div>`;
    return;
  }
  list.innerHTML = `<div class="card">${items.map(s => `
    <div class="list-row" data-id="${esc(s.id)}">
      ${icon('tabs', 20)}
      <div class="main">
        <div class="t">${esc(s.name)}</div>
        <div class="u">${esc(L('tabsCount', { n: String(s.tabs.length) }))} · ${esc(dayLabel(s.savedAt))} ${esc(timeLabel(s.savedAt))} · ${esc([...new Set(s.tabs.map(t => hostOf(t.url)))].slice(0, 5).join(', '))}</div>
      </div>
      <button class="btn" data-a="open">${esc(L('openInNewTabs'))}</button>
      <button class="btn primary" data-a="replace">${esc(L('restore'))}</button>
      <button class="icon-btn" data-a="rename" title="${esc(L('edit'))}">${icon('edit')}</button>
      <button class="icon-btn" data-a="remove" title="${esc(L('delete'))}">${icon('trash')}</button>
    </div>`).join('')}</div>`;
}

async function load(): Promise<void> {
  items = await api.invoke<SavedSession[]>('sessions.list');
  render();
}

$('#save').addEventListener('submit', async e => {
  e.preventDefault();
  await api.invoke('sessions.save', $<HTMLInputElement>('#name').value);
  $<HTMLInputElement>('#name').value = '';
});
list.addEventListener('click', e => {
  const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
  const id = (e.target as HTMLElement).closest<HTMLElement>('.list-row')?.dataset.id;
  if (!a || !id) return;
  if (a === 'open') api.invoke('sessions.restore', id, false);
  if (a === 'replace') api.invoke('sessions.restore', id, true);
  if (a === 'remove') api.invoke('sessions.remove', id);
  if (a === 'rename') {
    const s = items.find(x => x.id === id);
    const row = (e.target as HTMLElement).closest('.list-row')!;
    const t = row.querySelector('.t')!;
    t.innerHTML = `<input value="${esc(s?.name ?? '')}" style="width:100%;padding:4px 8px;border-radius:6px;border:1px solid var(--accent);background:var(--bg)" />`;
    const input = t.querySelector('input')!;
    input.focus();
    input.select();
    const done = () => api.invoke('sessions.rename', id, input.value);
    input.addEventListener('keydown', ev => ev.key === 'Enter' && done());
    input.addEventListener('blur', done);
  }
});
onEvent(name => name === 'sessions' && load());
onSettings(() => {
  document.title = L('sessions');
  render();
});
boot().then(load);
