import { api, boot, onSettings, lang, $, esc } from './common';

interface Item { title: string; link: string; date: number; summary: string; source: string }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let sources: { url: string; title: string }[] = [];
let items: Item[] = [];
let busy = false;

function render(): void {
  document.title = $('#h').textContent = T('RSS okuyucu', 'RSS reader');
  $('#go').textContent = T('Akış ekle', 'Add feed');
  $('#refresh').textContent = T('Yenile', 'Refresh');
  $('#sources').innerHTML = sources.map(s => `<span title="${esc(s.url)}">${esc(s.title)}<button data-url="${esc(s.url)}" aria-label="${T('Kaldır', 'Remove')}">✕</button></span>`).join('');
  $('#items').innerHTML = items.length ? items.map(i => `<div class="card i">${i.link ? `<a href="${esc(i.link)}">${esc(i.title)}</a>` : `<b>${esc(i.title)}</b>`}<div class="k">${esc(i.source)}${i.date ? ' · ' + esc(new Date(i.date).toLocaleString(lang)) : ''}</div>${i.summary ? `<p>${esc(i.summary)}</p>` : ''}</div>`).join('')
    : `<div class="empty">${busy ? T('Yükleniyor…', 'Loading…') : T('Henüz haber yok. Bir RSS veya Atom adresi ekle.', 'Nothing yet. Add an RSS or Atom address.')}</div>`;
}

async function load(): Promise<void> {
  sources = await api.invoke('rss.sources');
  busy = true;
  render();
  items = await api.invoke<Item[]>('rss.items');
  busy = false;
  render();
}

$('#add').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $<HTMLInputElement>('#url');
  $('#msg').textContent = '';
  if (await api.invoke<boolean>('rss.add', input.value)) {
    input.value = '';
    await load();
  } else $('#msg').textContent = T('Bu adreste okunabilir bir akış bulunamadı.', 'No readable feed at that address.');
});
$('#sources').addEventListener('click', async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-url]');
  if (!b) return;
  await api.invoke('rss.remove', b.dataset.url);
  await load();
});
$('#refresh').addEventListener('click', load);
onSettings(render);
(async () => {
  await boot();
  await load();
})();
