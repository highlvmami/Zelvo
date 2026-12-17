import notes from '../../SURUM_NOTLARI.txt';
import { boot, onSettings, lang, $, esc } from './common';

// K5: the release notes that ship with this version.
onSettings(() => {
  document.title = $('#h').textContent = lang === 'tr' ? 'Neler yeni' : "What's new";
});
$('#notes').innerHTML = notes.split(/\r?\n(?=v\d)/).filter(x => /^v\d/.test(x)).slice(0, 6).map(part => {
  const [head, ...rest] = part.split(/\r?\n/);
  return `<div class="card box"><h2>${esc(head)}</h2><pre>${esc(rest.filter(l => !/^-{5,}$/.test(l)).join('\n').trim())}</pre></div>`;
}).join('');
boot();
