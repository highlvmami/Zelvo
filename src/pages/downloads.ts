import { api, boot, onSettings, onEvent, settings, lang, L, esc, $, formatBytes, dayLabel } from './common';
import { icon } from '../shared/icons';
import type { DownloadInfo } from '../shared/types';

$('.sicon').innerHTML = icon('search');
const list = $('#list');
const q = $<HTMLInputElement>('#q');
let items: DownloadInfo[] = [];
const hashes = new Map<string, string>();

function stateText(d: DownloadInfo): string {
  switch (d.state) {
    case 'progressing': {
      const pct = d.total ? Math.round((d.received / d.total) * 100) + '% · ' : '';
      return `${pct}${formatBytes(d.received)}${d.total ? ' / ' + formatBytes(d.total) : ''}${d.speed ? ' · ' + formatBytes(d.speed) + '/s' : ''}`;
    }
    case 'paused': if (d.scheduledFor) return (lang === 'tr' ? 'Planlandı: ' : 'Scheduled: ') + new Date(d.scheduledFor).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }); return `${L('paused')} · ${formatBytes(d.received)}${d.total ? ' / ' + formatBytes(d.total) : ''}`;
    case 'completed': return `${L('completed')} · ${formatBytes(d.total || d.received)}`;
    case 'cancelled': return L('cancelled');
    default: return L('interrupted');
  }
}

function render(): void {
  const f = q.value.trim().toLowerCase();
  const rows = items.filter(d => !f || d.filename.toLowerCase().includes(f) || d.url.toLowerCase().includes(f));
  if (!rows.length) {
    list.innerHTML = `<div class="empty">${esc(L(f ? 'noResults' : 'empty'))}</div>`;
    return;
  }
  let lastDay = '';
  list.innerHTML = rows.map(d => {
    const day = dayLabel(d.startedAt);
    const head = day !== lastDay ? `${lastDay ? '</div>' : ''}<div class="group-title">${esc(day)}</div><div class="card">` : '';
    lastDay = day;
    const pct = d.total ? (d.received / d.total) * 100 : 0;
    const btns: string[] = [];
    if (d.state === 'progressing') btns.push(`<button class="icon-btn" data-a="pause" title="${esc(L('pause'))}">${icon('pause')}</button>`);
    if (d.state === 'paused' || (d.state === 'interrupted' && d.canResume)) btns.push(`<button class="icon-btn" data-a="resume" title="${esc(L('resume'))}">${icon('play')}</button>`);
    if (d.state === 'progressing' || d.state === 'paused') btns.push(`<button class="icon-btn" data-a="cancel" title="${esc(L('cancel'))}">${icon('close')}</button>`);
    if (d.state === 'completed') btns.push(`<button class="icon-btn" data-a="hash" title="SHA-256">#</button>`);
    if (d.state === 'completed') btns.push(`<button class="icon-btn" data-a="show" title="${esc(L('showInFolder'))}">${icon('folder')}</button>`);
    if (d.state === 'interrupted' || d.state === 'cancelled') btns.push(`<button class="icon-btn" data-a="retry" title="${esc(L('retry'))}">${icon('refresh')}</button>`);
    if (d.state !== 'progressing' && d.state !== 'paused') btns.push(`<button class="icon-btn" data-a="remove" title="${esc(L('delete'))}">${icon('trash')}</button>`);
    return `${head}<div class="list-row" data-id="${esc(d.id)}">
      ${icon('file', 22)}
      <div class="main"><div class="t" ${d.state === 'completed' ? 'data-a="open"' : ''} style="${d.state === 'cancelled' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(d.filename)}</div>
      <div class="u">${esc(stateText(d))}</div>
      ${hashes.has(d.id) ? `<div class="u" style="user-select:all;font-family:Consolas,monospace">SHA-256: ${esc(hashes.get(d.id)!)}</div>` : ''}
      ${d.state === 'progressing' || d.state === 'paused' ? `<div class="progress"><div style="width:${pct.toFixed(1)}%"></div></div>` : ''}</div>
      ${btns.join('')}</div>`;
  }).join('') + '</div>';
}

const pauseAll = document.createElement('button');
const resumeAll = document.createElement('button');
for (const [b, what] of [[pauseAll, 'pause'], [resumeAll, 'resume']] as const) {
  b.className = 'btn';
  b.addEventListener('click', () => api.invoke('downloads.all', what));
  list.before(b, ' ');
}
onSettings(() => {
  const tr = settings['general.language'] !== 'en';
  pauseAll.textContent = tr ? 'Tümünü duraklat' : 'Pause all';
  resumeAll.textContent = tr ? 'Tümünü sürdür' : 'Resume all';
});

async function load(): Promise<void> {
  items = await api.invoke<DownloadInfo[]>('downloads.list');
  render();
}

list.addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
  const id = (e.target as HTMLElement).closest<HTMLElement>('.list-row')?.dataset.id;
  if (!t || !id) return;
  const a = t.dataset.a;
  const d = items.find(x => x.id === id);
  if (a === 'retry' && d) return void api.invoke('nav.open', d.url, false);
  if (a === 'hash') return void api.invoke<string>('downloads.hash', id).then(h => {
    hashes.set(id, h || '?');
    render();
  });
  api.invoke('downloads.' + a, id);
});
q.addEventListener('input', render);
onEvent(name => name === 'downloads' && load());
onSettings(() => {
  document.title = L('downloads');
  $('#actions').innerHTML = `<button class="btn" id="clear">${esc(L('clearAll'))}</button>`;
  $('#clear').addEventListener('click', () => api.invoke('downloads.clear'));
  render();
});
boot().then(load);
