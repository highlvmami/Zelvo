import { api, boot, onSettings, onEvent, lang, $, esc } from './common';
import { icon } from '../shared/icons';

interface Watch { id: string; url: string; title: string; minutes: number; checkedAt: number; changedAt: number; unseen: boolean; added: string[]; removed: string[]; error?: boolean }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: Watch[] = [];
const when = (t: number) => (t ? new Date(t).toLocaleString(lang) : '—');

function render(): void {
  document.title = $('#h').textContent = T('Sayfa takipçisi', 'Page watcher');
  $('#info').textContent = T('Sayfalar Zelvo açıkken arka planda denetlenir; metin değişirse bildirim gelir. Oturum açmadan görünen hali takip edilir.', 'Pages are checked in the background while Zelvo is running; you are notified when the text changes. The signed-out version of the page is watched.');
  $('#addbtn').textContent = T('Takip et', 'Watch');
  const every = (m: number) => [15, 60, 180, 720, 1440].map(n => `<option value="${n}" ${n === m ? 'selected' : ''}>${n < 60 ? n + T(' dk', ' min') : n / 60 + T(' saat', ' h')}</option>`).join('');
  $('#list').innerHTML = list.length ? list.map(w => `<div class="card w" data-id="${esc(w.id)}">
    <div class="top"><div class="m"><a href="${esc(w.url)}">${esc(w.title)}</a><span class="u">${T('Son denetim', 'Last check')}: ${esc(when(w.checkedAt))}${w.changedAt ? ` · ${T('Son değişiklik', 'Last change')}: ${esc(when(w.changedAt))}` : ''}${w.error ? ` · ${T('Sayfaya ulaşılamadı', 'Page could not be reached')}` : ''}</span></div>
      ${w.unseen ? `<button class="btn" data-a="seen"><span class="new">${T('Değişti', 'Changed')}</span> ${T('Gördüm', 'Mark read')}</button>` : ''}
      <select data-a="every">${every(w.minutes)}</select>
      <button class="btn ghost" data-a="check" title="${T('Şimdi denetle', 'Check now')}">${icon('reload')}</button>
      <button class="btn ghost danger" data-a="remove" title="${T('Sil', 'Delete')}">${icon('trash')}</button></div>
    ${w.added.length || w.removed.length ? `<div class="diff">${w.removed.map(l => `<div class="r">${esc(l)}</div>`).join('')}${w.added.map(l => `<div class="a">${esc(l)}</div>`).join('')}</div>` : ''}
  </div>`).join('') : `<div class="empty">${T('Henüz takip edilen sayfa yok. Adres ekle veya bir sayfada sağ tık → “Bu sayfayı takip et”.', 'No watched pages yet. Add an address or right-click a page → “Watch this page”.')}</div>`;
}

async function load(): Promise<void> {
  list = await api.invoke<Watch[]>('watch.list');
  render();
}

$('#add').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $<HTMLInputElement>('#url');
  await api.invoke('watch.add', input.value);
  input.value = '';
});
$('#list').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (b) api.invoke('watch.' + b.dataset.a, b.closest<HTMLElement>('[data-id]')!.dataset.id);
});
$('#list').addEventListener('change', e => {
  const s = e.target as HTMLSelectElement;
  api.invoke('watch.interval', s.closest<HTMLElement>('[data-id]')!.dataset.id, Number(s.value));
});
onSettings(render);
onEvent(name => {
  if (name === 'watch') load();
});
(async () => {
  await boot();
  await load();
})();
