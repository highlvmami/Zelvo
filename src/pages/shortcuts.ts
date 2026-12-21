import { api, boot, lang, $, esc } from './common';

// F3: the keys as they are set now, on a page that prints well.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);

(async () => {
  await boot();
  document.title = $('#h').textContent = T('Zelvo klavye kısayolları', 'Zelvo keyboard shortcuts');
  $('#print').textContent = T('Yazdır', 'Print');
  $('#print').addEventListener('click', () => api.invoke('page.printSelf'));
  const k = await api.invoke<{ shortcuts: Record<string, string[]>; labels: Record<string, [string, string]> }>('keymap.get');
  const rows = Object.entries(k.shortcuts)
    .filter(([id, keys]) => keys.length && k.labels[id])
    .map(([id, keys]) => `<tr><td>${esc(k.labels[id][lang === 'tr' ? 0 : 1])}</td><td>${esc(keys.join(', '))}</td></tr>`);
  $('#list').innerHTML = `<table>${rows.join('')}</table>`;
})();
