import { api, boot, onSettings, lang, $ } from './common';
import { parseColor, toHex, toHsl } from '../shared/color';

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
const json = () => $<HTMLTextAreaElement>('#json');

function render(): void {
  document.title = $('#h').textContent = T('Geliştirici araçları', 'Developer tools');
  $('#json').setAttribute('aria-labelledby', 'h-json');
  $('#color').setAttribute('aria-labelledby', 'h-color');
  $('#h-json').textContent = T('JSON görüntüleyici', 'JSON viewer');
  $('#pretty').textContent = T('Düzenle', 'Format');
  $('#mini').textContent = T('Sıkıştır', 'Minify');
  $('#copy').textContent = T('Kopyala', 'Copy');
  $('#h-color').textContent = T('Renk seçici', 'Colour picker');
  $('#pick').hidden = true; // picking from a page is Menu > Tools > Colour picker
  $('#h-ruler').textContent = T('Cetvel', 'Ruler');
  $('#ruler').textContent = T('Bir web sayfasında Menü → Araçlar → “Cetvel” de, sonra sürükleyerek ölç. Esc ile kapat.', 'On a web page choose Menu → Tools → “Ruler”, then drag to measure. Esc closes it.');
  color();
}

function format(indent: number): void {
  try {
    json().value = JSON.stringify(JSON.parse(json().value), null, indent);
    $('#jsonmsg').textContent = T('Geçerli JSON', 'Valid JSON');
  } catch (e) {
    $('#jsonmsg').textContent = (e as Error).message;
  }
}

function color(): void {
  const c = parseColor($<HTMLInputElement>('#color').value);
  $('#swatch').style.background = c ? toHex(c) : 'transparent';
  $('#values').textContent = c ? `${toHex(c)}   rgb(${c.r}, ${c.g}, ${c.b})   ${toHsl(c)}` : '';
}

$('#pretty').addEventListener('click', () => format(2));
$('#mini').addEventListener('click', () => format(0));
$('#copy').addEventListener('click', () => navigator.clipboard.writeText(json().value));
$('#color').addEventListener('input', color);
$('#pick').addEventListener('click', async () => {
  const Dropper = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
  if (!Dropper) return;
  try {
    $<HTMLInputElement>('#color').value = (await new Dropper().open()).sRGBHex;
    color();
  } catch {
    /* cancelled */
  }
});
onSettings(render);
boot();
