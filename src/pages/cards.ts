import { api, boot, lang, $, esc } from './common';

// C4: question and answer cards. A card you knew moves up a box and comes later next time; one you did not goes back to the first.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
interface Card { id: string; q: string; a: string; box: number }
interface Deck { id: string; name: string; cards: Card[] }
let decks: Deck[] = [];
let open: Deck | null = null;
let queue: Card[] | null = null;
let shown = false;
let known = 0;
/** Cards already answered in this round: only the first answer counts towards the score. */
const shownBefore = new Set<string>();

const save = () => api.invoke('cards.save', decks);

function render(): void {
  $('#back').hidden = !open;
  $('#h').textContent = open ? open.name : T('Bilgi kartları', 'Study cards');
  const view = $('#view');
  if (queue) {
    const c = queue[0];
    view.innerHTML = c
      ? `<div id="study"><div class="k">${T('Kalan', 'Left')}: ${queue.length}</div><div class="card" id="face">${esc(shown ? c.a : c.q)}</div>${shown ? `<button class="btn" data-act="no">${T('Bilemedim (2)', 'Missed (2)')}</button><button class="btn primary" data-act="yes">${T('Bildim (1)', 'Knew it (1)')}</button>` : `<button class="btn primary" data-act="flip">${T('Cevabı göster (boşluk)', 'Show answer (space)')}</button>`}</div>`
      : `<div id="study"><p>${T(`Tur bitti: ${open!.cards.length} karttan ${known} tanesini ilk seferde bildin.`, `Round done: you knew ${known} of ${open!.cards.length} on the first try.`)}</p><button class="btn primary" data-act="done">${T('Tamam', 'OK')}</button></div>`;
    return;
  }
  if (!open) {
    view.innerHTML = `<form data-form="deck"><input name="name" maxlength="80" placeholder="${T('Yeni deste adı (örn. Tarih)', 'New deck name (e.g. History)')}" required /><button class="btn primary">${T('Deste oluştur', 'Create deck')}</button></form>`
      + decks.map(d => `<div class="card d"><b>${esc(d.name)}</b><span class="k">${d.cards.length} ${T('kart', 'cards')}</span><button class="btn" data-open="${esc(d.id)}">${T('Aç', 'Open')}</button><button class="btn ghost" data-deldeck="${esc(d.id)}">${T('Sil', 'Delete')}</button></div>`).join('');
    return;
  }
  view.innerHTML = `<form data-form="card"><input name="q" maxlength="1000" placeholder="${T('Soru', 'Question')}" required /><input name="a" maxlength="2000" placeholder="${T('Cevap', 'Answer')}" required /><button class="btn primary">${T('Kart ekle', 'Add card')}</button></form>`
    + (open.cards.length ? `<p><button class="btn primary" data-act="study">${T('Çalışmaya başla', 'Start studying')}</button></p>` : '')
    + open.cards.map(c => `<div class="card c"><span>${esc(c.q)}</span><i>${esc(c.a)}</i><button class="btn ghost" data-delcard="${esc(c.id)}">${T('Sil', 'Delete')}</button></div>`).join('');
}

function answer(ok: boolean): void {
  const c = queue!.shift()!;
  if (ok) {
    if (!shownBefore.has(c.id)) known++;
    c.box = Math.min(5, c.box + 1);
  } else {
    c.box = 1;
    queue!.push(c);
  }
  shownBefore.add(c.id);
  shown = false;
  save();
  render();
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const fd = new FormData(form);
  const get = (k: string) => String(fd.get(k) ?? '').trim();
  if (form.dataset.form === 'deck' && get('name')) decks.push({ id: crypto.randomUUID(), name: get('name'), cards: [] });
  else if (form.dataset.form === 'card' && open && get('q') && get('a')) open.cards.push({ id: crypto.randomUUID(), q: get('q'), a: get('a'), box: 1 });
  await save();
  render();
  document.querySelector<HTMLInputElement>('form input')?.focus();
});

document.addEventListener('click', async e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button, #face');
  if (!el) return;
  const d = el.dataset;
  if (el.id === 'back') { if (queue) queue = null; else open = null; }
  else if (d.open) open = decks.find(x => x.id === d.open) ?? null;
  else if (d.deldeck && confirm(T('Deste ve kartları silinsin mi?', 'Delete this deck and its cards?'))) decks = decks.filter(x => x.id !== d.deldeck);
  else if (d.delcard && open) open.cards = open.cards.filter(c => c.id !== d.delcard);
  else if (d.act === 'study' && open) {
    // Weakest first; inside a box the order is shuffled.
    queue = [...open.cards].map(c => ({ c, r: Math.random() })).sort((a, b) => a.c.box - b.c.box || a.r - b.r).map(x => x.c);
    shown = false;
    known = 0;
    shownBefore.clear();
  } else if (d.act === 'flip' || el.id === 'face') shown = !shown;
  else if (d.act === 'yes') return answer(true);
  else if (d.act === 'no') return answer(false);
  else if (d.act === 'done') queue = null;
  if (d.deldeck || d.delcard) await save();
  render();
});

addEventListener('keydown', e => {
  if (!queue?.length || (e.target as HTMLElement).matches('input, button')) return;
  if (e.key === ' ') { e.preventDefault(); shown = !shown; render(); }
  else if (shown && e.key === '1') answer(true);
  else if (shown && e.key === '2') answer(false);
});

(async () => {
  await boot();
  document.title = T('Bilgi kartları', 'Study cards');
  $('#back').textContent = T('Geri', 'Back');
  decks = await api.invoke<Deck[]>('cards.get');
  render();
})();
