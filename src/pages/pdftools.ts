import { PDFDocument, degrees } from 'pdf-lib';
import { api, boot, onSettings, lang, $, esc } from './common';
import { pageRanges } from '../shared/pageranges';

// C1: merging, splitting and turning PDF pages, on this computer.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
interface Item { name: string; doc: PDFDocument; pages: number; range: string; turn: number }
let items: Item[] = [];
let busy = false;
const say = (text: string) => void ($('#msg').textContent = text);

function render(): void {
  document.title = $('#h').textContent = T('PDF birleştir, böl, döndür', 'Merge, split, rotate PDFs');
  $('#info').textContent = T('Dosyalar hiçbir yere yüklenmez, asılları değişmez. Şifreli PDF’ler açılamaz; yer imleri ve doldurulabilir form alanları yeni dosyaya geçmeyebilir.', 'Files are not uploaded and the originals stay as they are. Encrypted PDFs cannot be opened; bookmarks and form fields may not carry over.');
  $('#hint').textContent = T('PDF dosyalarını buraya bırak', 'Drop PDF files here');
  $('#pick').textContent = T('Dosya seç', 'Choose files');
  $('#merge').textContent = items.length > 1 ? T('Tek PDF olarak birleştir', 'Merge into one PDF') : T('Yeni PDF olarak kaydet', 'Save as a new PDF');
  $('#split').textContent = T('Her sayfayı ayrı PDF yap', 'One PDF per page');
  $('#clear').textContent = T('Listeyi temizle', 'Clear the list');
  $('#acts').hidden = !items.length;
  for (const id of ['merge', 'split', 'clear', 'pick']) $<HTMLButtonElement>('#' + id).disabled = busy;
  $('#list').innerHTML = items.map((f, i) => `<div class="card f" data-i="${i}"><div class="m"><b>${esc(f.name)}</b><div class="k">${f.pages} ${T('sayfa', 'pages')}</div></div>
    <input data-range value="${esc(f.range)}" class="${pageRanges(f.range, f.pages) ? '' : 'bad'}" placeholder="${T('Hepsi (1-3, 5)', 'All (1-3, 5)')}" aria-label="${T('Alınacak sayfalar', 'Pages to take')}" title="${T('Alınacak sayfalar, istediğin sırayla: 1-3, 5, 8-', 'Pages to take, in any order: 1-3, 5, 8-')}">
    <button class="btn" data-a="turn" title="${T('Sayfaları sağa döndür', 'Turn the pages right')}">⟳ ${f.turn}°</button>
    <button class="btn ghost" data-a="up" ${i ? '' : 'disabled'} title="${T('Yukarı', 'Up')}">↑</button><button class="btn ghost" data-a="down" ${i < items.length - 1 ? '' : 'disabled'} title="${T('Aşağı', 'Down')}">↓</button>
    <button class="btn ghost danger" data-a="rm">${T('Çıkar', 'Remove')}</button></div>`).join('');
}

async function addFiles(files: Iterable<File>): Promise<void> {
  const failed: string[] = [];
  for (const f of files) {
    try {
      const doc = await PDFDocument.load(await f.arrayBuffer());
      items.push({ name: f.name.replace(/\.pdf$/i, ''), doc, pages: doc.getPageCount(), range: '', turn: 0 });
    } catch (e) {
      failed.push(`${f.name} (${/encrypted/i.test(String(e)) ? T('şifreli', 'encrypted') : T('okunamadı', 'unreadable')})`);
    }
  }
  say(failed.length ? T('Eklenemedi: ', 'Not added: ') + failed.join(', ') : '');
  render();
}

/** Copies the chosen pages of one file into a document, turned. */
async function put(out: PDFDocument, f: Item, pages: number[]): Promise<void> {
  for (const p of await out.copyPages(f.doc, pages)) {
    p.setRotation(degrees((((p.getRotation().angle + f.turn) % 360) + 360) % 360));
    out.addPage(p);
  }
}

async function build(split: boolean): Promise<void> {
  const chosen = items.map(f => pageRanges(f.range, f.pages));
  const wrong = chosen.findIndex(x => !x);
  if (wrong >= 0) return say(T(`“${items[wrong].name}” için sayfa aralığı yanlış. Örnek: 1-3, 5`, `The page range of “${items[wrong].name}” is wrong. Example: 1-3, 5`));
  const total = chosen.reduce((n, x) => n + x!.length, 0);
  if (split && total > 500) return say(T('Tek seferde en çok 500 sayfa ayrılabilir. Sayfa aralığı yaz.', 'At most 500 pages can be split at once. Enter a page range.'));
  busy = true;
  render();
  say(T('Hazırlanıyor…', 'Working…'));
  try {
    const files: { name: string; data: Uint8Array }[] = [];
    if (split) {
      for (const [i, f] of items.entries()) for (const p of chosen[i]!) {
        const out = await PDFDocument.create();
        await put(out, f, [p]);
        files.push({ name: `${f.name} - ${T('sayfa', 'page')} ${p + 1}`, data: await out.save() });
      }
    } else {
      const out = await PDFDocument.create();
      for (const [i, f] of items.entries()) await put(out, f, chosen[i]!);
      files.push({ name: items.length > 1 ? T('Birleştirilmiş', 'Merged') : items[0].name + T(' - düzenlendi', ' - edited'), data: await out.save() });
    }
    const ok = await api.invoke<boolean>('pdf.save', files);
    say(ok ? (split ? T(`${files.length} dosya kaydedildi.`, `${files.length} files saved.`) : T(`Kaydedildi: ${total} sayfa.`, `Saved: ${total} pages.`)) : '');
  } catch (e) {
    say(T('Yapılamadı: ', 'Failed: ') + String((e as Error).message ?? e).slice(0, 200));
  }
  busy = false;
  render();
}

$('#pick').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async () => {
  const el = $<HTMLInputElement>('#file');
  const files = [...(el.files ?? [])];
  el.value = '';
  await addFiles(files);
});
document.addEventListener('dragover', e => {
  e.preventDefault();
  $('#drop').classList.add('over');
});
document.addEventListener('dragleave', () => $('#drop').classList.remove('over'));
document.addEventListener('drop', e => {
  e.preventDefault();
  $('#drop').classList.remove('over');
  if (!busy) void addFiles(e.dataTransfer?.files ?? []);
});
$('#merge').addEventListener('click', () => build(false));
$('#split').addEventListener('click', () => build(true));
$('#clear').addEventListener('click', () => {
  items = [];
  say('');
  render();
});
$('#list').addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  const f = items[Number(el.closest<HTMLElement>('[data-i]')!.dataset.i)];
  f.range = el.value;
  el.classList.toggle('bad', !pageRanges(f.range, f.pages));
});
$('#list').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (!b || busy) return;
  const i = Number(b.closest<HTMLElement>('[data-i]')!.dataset.i);
  const a = b.dataset.a;
  if (a === 'turn') items[i].turn = (items[i].turn + 90) % 360;
  else if (a === 'rm') items.splice(i, 1);
  else {
    const j = a === 'up' ? i - 1 : i + 1;
    [items[i], items[j]] = [items[j], items[i]];
  }
  render();
});
onSettings(render);
(async () => {
  await boot();
  render();
})();
