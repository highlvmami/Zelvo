import { boot, onSettings, lang, $, esc } from './common';
import { diffLines } from '../shared/diff';
import { quickAnswer } from '../shared/calc';

// A3: text comparison and unit conversion, all on this computer.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);

function compare(): void {
  const a = $<HTMLTextAreaElement>('#a').value;
  const b = $<HTMLTextAreaElement>('#b').value;
  if (!a && !b) return void ($('#out').innerHTML = '');
  const lines = diffLines(a, b);
  const changed = lines.filter(l => l.op !== 'same').length;
  $('#out').innerHTML = `<p>${changed ? T(`${changed} satır farklı`, `${changed} lines differ`) : T('Metinler aynı', 'The texts are the same')}</p>` +
    lines.map(l => `<div class="${l.op}">${l.op === 'add' ? '+ ' : l.op === 'del' ? '− ' : '  '}${esc(l.text)}</div>`).join('');
}

function units(): void {
  const q = $<HTMLInputElement>('#q').value.trim();
  $('#ans').textContent = q ? quickAnswer(q) ?? T('Anlayamadım. Örnek: 5 km mil', 'Not understood. Example: 5 km to mi') : '';
}

function labels(): void {
  document.title = $('#h').textContent = T('Karşılaştır ve dönüştür', 'Compare and convert');
  $('#h-units').textContent = T('Birim ve hesap', 'Units and maths');
  $('#h-diff').textContent = T('Metin karşılaştırma', 'Text comparison');
  $<HTMLInputElement>('#q').placeholder = T('5 km mil · 72 f c · 3*(4+1)', '5 km to mi · 72 f to c · 3*(4+1)');
  $<HTMLTextAreaElement>('#a').placeholder = T('İlk metin', 'First text');
  $<HTMLTextAreaElement>('#b').placeholder = T('İkinci metin', 'Second text');
}

$('#q').addEventListener('input', units);
for (const id of ['#a', '#b']) $(id).addEventListener('input', compare);
onSettings(labels);
(async () => {
  await boot();
  labels();
})();
