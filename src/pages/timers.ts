import { api, boot, onSettings, onEvent, lang, $, esc } from './common';
import { icon } from '../shared/icons';
import type { Timer } from '../shared/timers';

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let list: Timer[] = [];

const left = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`;
};

function form(): void {
  const kind = $<HTMLSelectElement>('#kind');
  const v = $<HTMLInputElement>('#value');
  v.hidden = kind.value === 'pomodoro';
  v.type = kind.value === 'alarm' ? 'time' : 'number';
  v.min = '1';
  v.max = '1440';
  v.required = !v.hidden;
  v.placeholder = T('Dakika', 'Minutes');
}

function render(): void {
  document.title = $('#h').textContent = T('Zamanlayıcı ve alarm', 'Timers and alarms');
  $('#info').textContent = T('Süre dolunca bildirim gelir. Zelvo açıkken çalışır.', 'You get a notification when time is up. Works while Zelvo is open.');
  const kind = $<HTMLSelectElement>('#kind');
  const chosen = kind.value || 'timer';
  kind.innerHTML = `<option value="timer">${T('Zamanlayıcı', 'Timer')}</option><option value="alarm">${T('Alarm', 'Alarm')}</option><option value="pomodoro">Pomodoro (25/5)</option>`;
  kind.value = chosen;
  $<HTMLInputElement>('#label').placeholder = T('Etiket (isteğe bağlı)', 'Label (optional)');
  $('#go').textContent = T('Başlat', 'Start');
  form();
  draw();
}

function draw(): void {
  const name = (t: Timer) => t.label || (t.kind === 'alarm' ? `${T('Alarm', 'Alarm')} ${t.time}` : t.kind === 'pomodoro' ? `Pomodoro · ${t.onBreak ? T('mola', 'break') : T('çalışma', 'work')} · ${t.rounds ?? 0} ${T('tur', 'rounds')}` : `${t.minutes} ${T('dk', 'min')}`);
  $('#list').innerHTML = list.length ? list.map(t => `<div class="card t${t.at ? '' : ' off'}" data-id="${esc(t.id)}">
    <div class="left">${t.kind === 'alarm' ? esc(t.time ?? '') : left(t.at ? t.at - Date.now() : (t.minutes ?? 25) * 60_000)}</div>
    <div class="m">${esc(name(t))}${t.kind === 'alarm' && t.at ? `<div class="k">${left(t.at - Date.now())} ${T('sonra', 'left')}</div>` : ''}</div>
    <button class="btn ghost" data-a="toggle">${icon(t.at ? 'pause' : 'play')}</button><button class="btn ghost danger" data-a="remove">${icon('trash')}</button></div>`).join('') : `<div class="empty">${T('Henüz zamanlayıcı yok.', 'No timers yet.')}</div>`;
}

async function load(): Promise<void> {
  list = await api.invoke<Timer[]>('timer.list');
  draw();
}

$('#kind').addEventListener('change', form);
$('#add').addEventListener('submit', async e => {
  e.preventDefault();
  await api.invoke('timer.add', $<HTMLSelectElement>('#kind').value, $<HTMLInputElement>('#label').value, $<HTMLInputElement>('#value').value);
  $<HTMLInputElement>('#label').value = '';
});
$('#list').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
  if (b) api.invoke('timer.' + b.dataset.a, b.closest<HTMLElement>('[data-id]')!.dataset.id);
});
onSettings(render);
onEvent(name => {
  if (name === 'timers') load();
});
(async () => {
  await boot();
  await load();
  setInterval(draw, 1000);
})();
