import { api, boot, lang, $, esc } from './common';

// E3: badges, counted from data already on this computer.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
const ICONS: Record<string, string> = { walk: '🧭', trip: '🌍', ask: '❓', scholar: '🔬', shield: '🛡️', wall: '🏰', week: '📅', month: '🏅', note: '📝', mark: '🔖', get: '📥', done: '✅', style: '🎨' };
interface B { id: string; tr: string; en: string; trDesc: string; enDesc: string; have: number; need: number; at: number }

(async () => {
  await boot();
  document.title = $('#h').textContent = T('Rozetlerim', 'My badges');
  const list = await api.invoke<B[]>('badges.list');
  const got = list.filter(b => b.at || b.have >= b.need).length;
  $('#info').textContent = T(`${list.length} rozetten ${got} tanesi kazanıldı. Sayılar bu bilgisayardaki istatistiklerden gelir; istatistik silinirse ilerleme de sıfırlanır, kazanılan rozetler kalır.`, `${got} of ${list.length} badges earned. Counts come from the statistics on this computer; clearing them resets progress but earned badges stay.`);
  $('#grid').innerHTML = list.map(b => {
    const ok = b.at || b.have >= b.need;
    return `<div class="card b${ok ? ' got' : ''}"><div class="ico">${ICONS[b.id] ?? '★'}</div><div style="flex:1"><h3>${esc(T(b.tr, b.en))}</h3><p>${esc(T(b.trDesc, b.enDesc))}</p>${ok ? `<p>${b.at ? new Date(b.at).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB') : T('Kazanıldı', 'Earned')}</p>` : `<div class="bar"><i style="width:${Math.round((b.have / b.need) * 100)}%"></i></div><p>${b.have} / ${b.need}</p>`}</div></div>`;
  }).join('');
})();
