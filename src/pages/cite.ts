import { api, boot, lang, $, esc } from './common';
import { apaReference, type PageMeta } from '../shared/cite';

// C3: the saved references, newest first; "copy all" sorts them as a reference list is sorted.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: (PageMeta & { id: string })[] = [];
const ref = (p: PageMeta) => apaReference(p, lang === 'tr' ? 'tr' : 'en');
const copy = (text: string, b: HTMLElement) => navigator.clipboard.writeText(text).then(() => (b.textContent = T('Kopyalandı', 'Copied')));

async function load(): Promise<void> {
  list = await api.invoke<typeof list>('cite.list');
  $('#list').innerHTML = list.map(p => `<div class="card r"><p>${esc(ref(p))}</p><button class="btn" data-copy="${esc(p.id)}">${T('Kopyala', 'Copy')}</button><button class="btn ghost" data-rm="${esc(p.id)}">${T('Sil', 'Delete')}</button></div>`).join('')
    || `<p class="k">${T('Henüz kaynak yok. Bir sayfadayken ⋮ menüsünden “Bu sayfadan kaynakça (APA)” de.', 'No references yet. On a page, pick “Cite this page (APA)” from the ⋮ menu.')}</p>`;
  $('#all').hidden = !list.length;
}

document.addEventListener('click', async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  if (b.id === 'all') await copy(list.map(ref).sort((a, z) => a.localeCompare(z, 'tr')).join('\n\n'), b);
  else if (b.dataset.copy) await copy(ref(list.find(p => p.id === b.dataset.copy)!), b);
  else if (b.dataset.rm) {
    await api.invoke('cite.remove', b.dataset.rm);
    await load();
  }
});

(async () => {
  await boot();
  document.title = $('#h').textContent = T('Kaynakçam', 'My references');
  $('#all').textContent = T('Tümünü kopyala', 'Copy all');
  $('#info').textContent = T('APA 7 biçiminde, sayfanın kendisi hakkında verdiği bilgilerden üretilir. Sayfa yazar ya da tarih vermiyorsa eksik kalır; teslim etmeden önce kontrol et. Eğik yazılması gereken başlığı ödevine yapıştırınca elle eğik yap.', 'APA 7, built from what the page says about itself. If it gives no author or date they are missing; check before you hand it in. Italicise the title yourself after pasting.');
  await load();
})();
