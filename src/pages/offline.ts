import { api, boot, onSettings, onEvent, lang, $, esc, formatBytes } from './common';
import { icon } from '../shared/icons';

interface Saved { id: string; url: string; title: string; size: number; savedAt: number }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: Saved[] = [];

function render(): void {
  document.title = $('#h').textContent = T('Çevrimdışı okuma', 'Offline pages');
  $('#info').textContent = T('Bir sayfayı kaydetmek için Menü → Araçlar → “Çevrimdışı okumaya kaydet”.', 'To save a page use Menu → Tools → “Save for offline reading”.');
  $('#list').innerHTML = list.length ? list.map(p => `<div class="card p" data-id="${esc(p.id)}"><div class="m"><div><b>${esc(p.title)}</b></div><div class="k">${esc(p.url)}</div><div class="k">${esc(new Date(p.savedAt).toLocaleString(lang))} · ${formatBytes(p.size)}</div></div>
    <button class="btn primary" data-a="open">${T('Oku', 'Read')}</button><button class="btn ghost danger" data-a="remove" title="${T('Sil', 'Delete')}">${icon('trash')}</button></div>`).join('') : `<div class="empty">${T('Kaydedilmiş sayfa yok.', 'No saved pages.')}</div>`;
}

async function load(): Promise<void> {
  list = await api.invoke<Saved[]>('offline.list');
  render();
}

$('#list').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (b) api.invoke('offline.' + b.dataset.a, b.closest<HTMLElement>('[data-id]')!.dataset.id);
});
onSettings(render);
onEvent(name => {
  if (name === 'offline') load();
});
(async () => {
  await boot();
  await load();
})();
