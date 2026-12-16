import { api, boot, onSettings, onEvent, lang, $, esc } from './common';
import { icon } from '../shared/icons';
import type { Macro } from '../shared/macro';

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: Macro[] = [];
const verb = (t: string) => ({ click: T('Tıkla', 'Click'), input: T('Yaz', 'Type'), enter: 'Enter' })[t] ?? t;

function render(): void {
  document.title = $('#h').textContent = T('Otomasyonlar', 'Automations');
  $('#info').textContent = T('Menü → Araçlar → “Kaydı başlat” ile bir sitedeki tıklamaları ve yazdıklarını kaydet. Şifre, kart ve doğrulama kodu alanları kaydedilmez. Kayıt yalnızca kaydedildiği sitede çalışır.', 'Use Menu → Tools → “Start recording” to record your clicks and typing on a site. Password, card and code fields are never recorded. A recording only acts on the site it was made on.');
  $('#list').innerHTML = list.length ? list.map(m => `<div class="card m" data-id="${esc(m.id)}">
    <div class="top"><input value="${esc(m.name)}" maxlength="80" /><button class="btn primary" data-a="run">${icon('play')} ${T('Çalıştır', 'Run')}</button><button class="btn ghost danger" data-a="remove" title="${T('Sil', 'Delete')}">${icon('trash')}</button></div>
    <details><summary>${m.steps.length} ${T('adım', 'steps')} · ${esc(m.startUrl.slice(0, 90))}</summary><ol>${m.steps.map(s => `<li>${esc(verb(s.type))} ${esc(s.selector)}${s.value !== undefined ? ` = “${esc(s.value)}”` : ''}</li>`).join('')}</ol></details></div>`).join('')
    : `<div class="empty">${T('Henüz kayıt yok.', 'No recordings yet.')}</div>`;
}

async function load(): Promise<void> {
  list = await api.invoke<Macro[]>('macro.list');
  render();
}

$('#list').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (b) api.invoke('macro.' + b.dataset.a, b.closest<HTMLElement>('[data-id]')!.dataset.id);
});
$('#list').addEventListener('change', e => {
  const i = e.target as HTMLInputElement;
  api.invoke('macro.rename', i.closest<HTMLElement>('[data-id]')!.dataset.id, i.value);
});
onSettings(render);
onEvent(name => {
  if (name === 'macros') load();
});
(async () => {
  await boot();
  await load();
})();
