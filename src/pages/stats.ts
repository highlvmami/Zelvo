import { api, boot, onSettings, lang, $, esc } from './common';
import { icon } from '../shared/icons';

// G3 browsing statistics, all computed from data stored on this computer.
interface Day { hosts: Record<string, number>; pages: number; searches: number; blocked: number }

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
let days: Record<string, Day> = {};
let range = 7;

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dur = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} ${T('sa', 'h')} ${m} ${T('dk', 'min')}` : `${m} ${T('dk', 'min')}`;
};
const total = (d?: Day) => (d ? Object.values(d.hosts).reduce((a, b) => a + b, 0) : 0);

function render(): void {
  $('#h').textContent = T('İstatistikler', 'Statistics');
  document.title = $('#h').textContent!;
  $('#clear').innerHTML = `${icon('trash')} ${T('Temizle', 'Clear')}`;
  $('#range').innerHTML = [[1, T('Bugün', 'Today')], [7, T('7 gün', '7 days')], [30, T('30 gün', '30 days')]].map(([n, l]) => `<button class="btn ghost${range === n ? ' on' : ''}" data-r="${n}">${l}</button>`).join('');
  const list: { k: string; d: Day | undefined; date: Date }[] = [];
  for (let i = range - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    list.push({ k: key(date), d: days[key(date)], date });
  }
  const sum = list.reduce((a, x) => ({ time: a.time + total(x.d), pages: a.pages + (x.d?.pages ?? 0), searches: a.searches + (x.d?.searches ?? 0), blocked: a.blocked + (x.d?.blocked ?? 0) }), { time: 0, pages: 0, searches: 0, blocked: 0 });
  const box = (k: string, v: string) => `<div class="card"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`;
  $('#sum').innerHTML = box(T('Etkin süre', 'Active time'), dur(sum.time)) + box(T('Açılan sayfa', 'Pages opened'), sum.pages.toLocaleString(lang)) +
    box(T('Google araması', 'Google searches'), sum.searches.toLocaleString(lang)) + box(T('Engellenen istek', 'Blocked requests'), sum.blocked.toLocaleString(lang));
  // Chart: last 7 days always (or 30 when chosen), by active time.
  const chartDays = range === 1 ? list.slice(-1) : list.slice(-Math.min(range, 14));
  const max = Math.max(60, ...chartDays.map(x => total(x.d)));
  $('#h-chart').textContent = T('Günlük etkin süre', 'Active time per day');
  $('#chart').innerHTML = chartDays.map((x, i) => `<div class="col${i === chartDays.length - 1 ? ' today' : ''}"><div class="n">${total(x.d) ? dur(total(x.d)) : ''}</div><div class="b" style="height:${Math.round((total(x.d) / max) * 100)}%"></div><div class="l">${esc(x.date.toLocaleDateString(lang, { weekday: 'short', day: 'numeric' }))}</div></div>`).join('');
  const hosts = new Map<string, number>();
  for (const x of list) for (const [h, s] of Object.entries(x.d?.hosts ?? {})) hosts.set(h, (hosts.get(h) ?? 0) + s);
  const top = [...hosts].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const tmax = top[0]?.[1] ?? 1;
  $('#h-sites').textContent = T('En çok vakit geçirilen siteler', 'Top sites by time');
  $('#sites').innerHTML = top.length ? top.map(([h, s]) => `<div class="site"><img src="https://${esc(h)}/favicon.ico" alt="" /><div><div class="nm">${esc(h)}</div><div class="bar" style="width:${Math.round((s / tmax) * 100)}%"></div></div><div class="tm">${dur(s)}</div></div>`).join('')
    : `<div class="empty">${T('Henüz veri yok. Gezindikçe burada görünür.', 'No data yet. It appears as you browse.')}</div>`;
  $('#sites').querySelectorAll('img').forEach(img => img.addEventListener('error', () => ((img as HTMLImageElement).style.visibility = 'hidden')));
}

document.addEventListener('click', async e => {
  const r = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
  if (r) {
    range = Number(r.dataset.r);
    return render();
  }
  if ((e.target as HTMLElement).closest('#clear')) {
    if (!confirm(T('Tüm istatistikler silinsin mi?', 'Delete all statistics?'))) return;
    await api.invoke('stats.clear');
    days = {};
    render();
  }
});

onSettings(render);
(async () => {
  await boot();
  days = await api.invoke<Record<string, Day>>('stats.data');
  render();
  setInterval(async () => {
    days = await api.invoke<Record<string, Day>>('stats.data');
    render();
  }, 15000);
})();
