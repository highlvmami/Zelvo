import { api, boot, onSettings, onEvent, lang, $, esc } from './common';
import { icon } from '../shared/icons';

interface Card { id: string; text: string; url: string; title: string; color: number; x: number; y: number }
interface Board { id: string; name: string; cards: Card[] }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: Board[] = [];
let current = localStorage.getItem('zelvo.board') ?? '';
const board = () => list.find(b => b.id === current) ?? list[0];

function render(): void {
  const b = board();
  if (!b) return;
  current = b.id;
  document.title = T('Araştırma panosu', 'Research board');
  $('#boards').innerHTML = list.map(x => `<option value="${esc(x.id)}" ${x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $<HTMLInputElement>('#name').value = b.name;
  $('#name').title = lang === 'tr' ? 'Panonun adı' : 'Name of the board';
  $('#newboard').textContent = T('Yeni pano', 'New board');
  $('#delboard').innerHTML = icon('trash');
  $('#delboard').title = T('Panoyu sil', 'Delete board');
  $('#export').textContent = T('Markdown olarak kaydet', 'Save as Markdown');
  $('#newcard').textContent = T('Kart ekle', 'Add card');
  $('#canvas').innerHTML = b.cards.length ? b.cards.map(c => `<div class="card-b c${c.color}" data-id="${esc(c.id)}" style="left:${c.x}px;top:${c.y}px">
    <div class="grip">${c.url ? `<a href="${esc(c.url)}" title="${esc(c.url)}">${esc(c.title || c.url)}</a>` : '<span class="sp"></span>'}<button data-a="color" title="${T('Renk', 'Colour')}">${icon('palette', 14)}</button><button data-a="del" title="${T('Sil', 'Delete')}">${icon('close', 14)}</button></div>
    <textarea placeholder="${T('Not…', 'Note…')}">${esc(c.text)}</textarea></div>`).join('')
    : `<div class="empty">${T('Pano boş. “Kart ekle”ye bas veya bir sayfada metin seçip sağ tık → “Panoya ekle”.', 'The board is empty. Press “Add card”, or select text on a page and right-click → “Add to board”.')}</div>`;
}

async function load(): Promise<void> {
  list = await api.invoke<Board[]>('board.list');
  render();
}

$('#boards').addEventListener('change', e => {
  current = (e.target as HTMLSelectElement).value;
  localStorage.setItem('zelvo.board', current);
  render();
});
$('#name').addEventListener('change', e => api.invoke('board.rename', current, (e.target as HTMLInputElement).value));
$('#newboard').addEventListener('click', async () => {
  current = await api.invoke<string>('board.create', '');
  localStorage.setItem('zelvo.board', current);
  await load();
});
$('#delboard').addEventListener('click', async () => {
  if (confirm(T(`"${board().name}" panosu silinsin mi?`, `Delete the board "${board().name}"?`))) await api.invoke('board.remove', current);
});
$('#newcard').addEventListener('click', () => api.invoke('board.addCard', current, {}));
$('#export').addEventListener('click', () => api.invoke('board.export', current));

const cardOf = (el: Element) => el.closest<HTMLElement>('.card-b')!;
$('#canvas').addEventListener('change', e => {
  const ta = e.target as HTMLTextAreaElement;
  const c = board().cards.find(x => x.id === cardOf(ta).dataset.id)!;
  c.text = ta.value;
  api.invoke('board.updateCard', current, c.id, { text: ta.value });
});
$('#canvas').addEventListener('click', e => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (!btn) return;
  const c = board().cards.find(x => x.id === cardOf(btn).dataset.id)!;
  if (btn.dataset.a === 'del') api.invoke('board.removeCard', current, c.id);
  else api.invoke('board.updateCard', current, c.id, { color: (c.color + 1) % 5 });
});
$('#canvas').addEventListener('pointerdown', e => {
  const t = e.target as HTMLElement;
  if (!t.closest('.grip') || t.closest('a, button')) return;
  const el = cardOf(t);
  const sx = e.clientX - el.offsetLeft;
  const sy = e.clientY - el.offsetTop;
  const move = (m: PointerEvent) => {
    el.style.left = Math.max(0, m.clientX - sx) + 'px';
    el.style.top = Math.max(0, m.clientY - sy) + 'px';
  };
  const up = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    api.invoke('board.updateCard', current, el.dataset.id, { x: parseInt(el.style.left), y: parseInt(el.style.top) });
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
});

onSettings(render);
onEvent(name => {
  // Re-rendering while the user types would move the cursor.
  if (name === 'board' && !document.activeElement?.matches('textarea')) load();
});
(async () => {
  await boot();
  await load();
})();
