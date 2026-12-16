import { api, boot, onSettings, lang, $, esc, formatBytes } from './common';
import { icon } from '../shared/icons';

// G1 task manager: memory and CPU per tab, plus the browser, GPU and helper processes.
interface Task { id: number; title: string; url: string; pid: number; memory: number; cpu: number; sleeping: boolean; private: boolean; audible: boolean }
interface Use { memory: number; cpu: number }
interface Data { tabs: Task[]; browser: Use; gpu: Use; other: Use; total: Use }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let sort: 'memory' | 'cpu' | 'title' = 'memory';
let data: Data | null = null;

function render(): void {
  if (!data) return;
  $('#h').textContent = T('Görev yöneticisi', 'Task manager');
  document.title = $('#h').textContent!;
  const box = (k: string, u: Use) => `<div class="card"><div class="k">${esc(k)}</div><div class="v">${formatBytes(u.memory)}</div><div class="k">CPU ${u.cpu.toFixed(1)}%</div></div>`;
  const tabsUse = data.tabs.reduce((a, t) => ({ memory: a.memory + t.memory, cpu: a.cpu + t.cpu }), { memory: 0, cpu: 0 });
  $('#sum').innerHTML = box(T('Toplam', 'Total'), data.total) + box(T('Sekmeler', 'Tabs'), tabsUse) + box(T('Tarayıcı', 'Browser'), data.browser) + box('GPU', data.gpu);
  $('#head').innerHTML = `<tr><th data-s="title">${T('Sekme', 'Tab')}</th><th class="n" data-s="memory">${T('Bellek', 'Memory')}${sort === 'memory' ? ' ↓' : ''}</th><th class="n" data-s="cpu">CPU${sort === 'cpu' ? ' ↓' : ''}</th><th class="n">PID</th><th></th></tr>`;
  const max = Math.max(1, ...data.tabs.map(t => t.memory));
  const rows = [...data.tabs].sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : b[sort] - a[sort]));
  $('#rows').innerHTML = rows.map(t => `<tr>
    <td><div class="t" data-act="go" data-id="${t.id}">${esc(t.title || t.url)}${t.sleeping ? `<span class="tag">${T('uyuyor', 'sleeping')}</span>` : ''}${t.private ? `<span class="tag">${T('gizli', 'private')}</span>` : ''}${t.audible ? `<span class="tag">${T('ses', 'audio')}</span>` : ''}</div><div class="u">${esc(t.url)}</div><div class="bar" style="width:${Math.round((t.memory / max) * 100)}%"></div></td>
    <td class="n">${t.sleeping ? '—' : formatBytes(t.memory)}</td><td class="n">${t.sleeping ? '—' : t.cpu.toFixed(1) + '%'}</td><td class="n">${t.pid || '—'}</td>
    <td class="acts"><button class="btn ghost" data-act="reload" data-id="${t.id}" title="${T('Yenile', 'Reload')}">${icon('reload')}</button><button class="btn ghost" data-act="sleep" data-id="${t.id}" title="${T('Uyut', 'Sleep')}" ${t.sleeping ? 'disabled' : ''}>${icon('pause')}</button><button class="btn ghost danger" data-act="close" data-id="${t.id}" title="${T('Kapat', 'Close')}">${icon('close')}</button></td></tr>`).join('');
}

async function refresh(): Promise<void> {
  data = await api.invoke<Data>('tasks.list');
  render();
}

document.addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const th = t.closest<HTMLElement>('th[data-s]');
  if (th) {
    sort = th.dataset.s as typeof sort;
    return render();
  }
  const b = t.closest<HTMLElement>('[data-act]');
  if (!b) return;
  const id = Number(b.dataset.id);
  const act = b.dataset.act;
  if (act === 'go') await api.invoke('tasks.activate', id);
  else await api.invoke('tasks.' + act, id);
  setTimeout(refresh, 300);
});

onSettings(render);
(async () => {
  await boot();
  await refresh();
  setInterval(refresh, 2000);
})();
