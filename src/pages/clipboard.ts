import { api, boot, lang, $, esc, onEvent } from './common';
import { icon } from '../shared/icons';

// P6: the last texts copied while Zelvo was in front; kept in memory only.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let items: { text: string; at: number }[] = [];

async function render(): Promise<void> {
  const on = await api.invoke<boolean>('clip.enabled');
  items = await api.invoke('clip.list');
  $('#info').textContent = on
    ? T('Zelvo öndeyken kopyaladığın son 20 yazı. Yalnızca bellekte tutulur, Zelvo kapanınca silinir. Tıklayınca yeniden kopyalanır.', 'The last 20 texts you copied while Zelvo was in front. Kept in memory only and erased when Zelvo closes. Click one to copy it again.')
    : T('Pano geçmişi kapalı. Ayarlar → Araçlar → "Pano geçmişi" ile açabilirsin.', 'Clipboard history is off. Turn it on in Settings → Tools → "Clipboard history".');
  $('#list').innerHTML = items.map((x, i) => `<div class="list-row"><div class="main"><div class="t" data-copy="${i}" title="${T('Kopyala', 'Copy')}">${esc(x.text)}</div><div class="u">${new Date(x.at).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-GB')}</div></div><button class="icon-btn" data-rm="${i}" title="${T('Sil', 'Delete')}">${icon('trash', 14)}</button></div>`).join('')
    || `<div class="list-row k">${T('Henüz bir şey kopyalanmadı.', 'Nothing copied yet.')}</div>`;
}

$('#list').addEventListener('click', async e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-copy], [data-rm]');
  if (!el) return;
  if (el.dataset.copy) {
    await api.invoke('clip.copy', Number(el.dataset.copy));
    el.style.outline = '2px solid var(--accent)';
    setTimeout(() => (el.style.outline = ''), 500);
  } else await api.invoke('clip.remove', Number(el.dataset.rm));
});
$('#clear').addEventListener('click', () => api.invoke('clip.clear'));
onEvent(name => name === 'clipboard' && render());

(async () => {
  await boot();
  document.title = $('#h').textContent = T('Pano geçmişi', 'Clipboard history');
  $('#clear').innerHTML = `${icon('trash', 14)} ${T('Hepsini sil', 'Clear all')}`;
  render();
})();
