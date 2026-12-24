import { api, boot, onEvent, onSettings, lang, $, esc } from './common';
import { icon } from '../shared/icons';

interface Note { id: string; title: string; body: string; updated: number }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
const body = $<HTMLTextAreaElement>('#body');
let notes: Note[] = [];
let current = '';
let timer = 0;

function render(): void {
  const q = $<HTMLInputElement>('#find').value.trim().toLocaleLowerCase(lang);
  const list = notes.filter(n => !q || n.body.toLocaleLowerCase(lang).includes(q));
  $('#nlist').innerHTML = list.length ? list.map(n => {
    const lines = n.body.trim().split('\n');
    return `<div class="nitem${n.id === current ? ' on' : ''}" data-id="${n.id}"><div class="t">${esc(lines[0] || T('Boş not', 'Empty note'))}</div><div class="p">${esc(new Date(n.updated).toLocaleString(lang))} · ${esc(lines.slice(1).join(' ').slice(0, 80))}</div></div>`;
  }).join('') : `<div class="empty">${esc(q ? T('Sonuç yok', 'No results') : T('Henüz not yok', 'No notes yet'))}</div>`;
  $('#editor').classList.toggle('empty', !current);
}

function open(id: string): void {
  flush();
  current = id;
  const n = notes.find(x => x.id === id);
  body.value = n?.body ?? '';
  document.body.classList.toggle('editing', !!n);
  render();
  if (n) body.focus();
}

function flush(): void {
  if (!timer) return;
  clearTimeout(timer);
  timer = 0;
  api.invoke('notes.save', current, body.value);
}

body.addEventListener('input', () => {
  $('#state').textContent = T('Kaydediliyor…', 'Saving…');
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    api.invoke('notes.save', current, body.value).then(() => ($('#state').textContent = T('Kaydedildi', 'Saved')));
  }, 500);
});
$('#find').addEventListener('input', render);
$('#nlist').addEventListener('click', e => {
  const it = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
  if (it) open(it.dataset.id!);
});
$('#new').addEventListener('click', async () => {
  const n = await api.invoke<Note>('notes.create', '');
  notes.unshift(n);
  open(n.id);
});
$('#back').addEventListener('click', () => {
  flush();
  document.body.classList.remove('editing');
  current = '';
  render();
});
$('#del').addEventListener('click', async () => {
  if (!current || !confirm(T('Bu not silinsin mi?', 'Delete this note?'))) return;
  clearTimeout(timer);
  timer = 0;
  await api.invoke('notes.remove', current);
  current = '';
  document.body.classList.remove('editing');
  notes = await api.invoke<Note[]>('notes.list');
  render();
});
$('#export').addEventListener('click', async () => {
  flush();
  const ok = await api.invoke('notes.export');
  $('#state').textContent = ok ? T('Dışa aktarıldı', 'Exported') : T('Dışa aktarılmadı', 'Not exported');
});
$('#link').addEventListener('click', async () => {
  const p = await api.invoke<{ title: string; url: string } | null>('notes.pageLink');
  if (!p) return;
  const ins = `${p.title}\n${p.url}\n`;
  const at = body.selectionStart;
  body.setRangeText((at > 0 && body.value[at - 1] !== '\n' ? '\n' : '') + ins, at, body.selectionEnd, 'end');
  body.dispatchEvent(new Event('input'));
  body.focus();
});
onEvent(async (name, id) => {
  if (name !== 'notes') return;
  notes = await api.invoke<Note[]>('notes.list');
  // Another window/panel edited the open note: refresh it unless we are typing.
  if (id === current && !timer) body.value = notes.find(x => x.id === current)?.body ?? '';
  render();
});
onSettings(() => {
  document.title = T('Notlar', 'Notes');
  $<HTMLInputElement>('#find').placeholder = T('Notlarda ara', 'Search notes');
  $('#export').textContent = T('Markdown olarak kaydet', 'Save as Markdown');
  $('#new').innerHTML = `${icon('plus')} ${esc(T('Yeni', 'New'))}`;
  $('#back').innerHTML = `${icon('back')} ${esc(T('Notlar', 'Notes'))}`;
  $('#link').innerHTML = `${icon('globe')} ${esc(T('Sayfayı ekle', 'Add page'))}`;
  $('#link').title = T('Etkin sekmenin başlığını ve adresini nota ekle', 'Insert the active tab title and address');
  $('#del').innerHTML = icon('trash');
  body.placeholder = T('Yazmaya başla… İlk satır notun başlığı olur.', 'Start typing… The first line becomes the title.');
  render();
});
window.addEventListener('beforeunload', flush);
(async () => {
  await boot();
  notes = await api.invoke<Note[]>('notes.list');
  render();
  // Opened from the search for one note.
  const wanted = () => notes.some(n => n.id === location.hash.slice(1)) && open(location.hash.slice(1));
  wanted();
  window.addEventListener('hashchange', wanted);
})();
