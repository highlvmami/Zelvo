import { api, boot, lang, $ } from './common';

// A1: pick a colour from a picture of the page you were on.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);

(async () => {
  await boot();
  document.title = $('#h').textContent = T('Renk damlalığı', 'Colour picker');
  const shot = await api.invoke<{ data: string } | null>('shot.get', new URLSearchParams(location.search).get('id') ?? '');
  if (!shot) {
    $('#hint').textContent = T('Görüntü bulunamadı. Bir sayfada Menü → Araçlar → Renk damlalığı de.', 'No picture. Choose Menu → Tools → Colour picker on a page.');
    return;
  }
  $('#hint').textContent = T('Rengini istediğin noktaya tıkla; kod panoya kopyalanır.', 'Click a spot to copy its colour code.');
  const img = new Image();
  img.src = shot.data;
  await img.decode();
  const canvas = $<HTMLCanvasElement>('#c');
  canvas.width = img.width;
  canvas.height = img.height;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0);
  const at = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    const [R, G, B] = c.getImageData(Math.floor(((e.clientX - r.left) / r.width) * canvas.width), Math.floor(((e.clientY - r.top) / r.height) * canvas.height), 1, 1).data;
    return { hex: '#' + [R, G, B].map(v => v.toString(16).padStart(2, '0')).join(''), rgb: `rgb(${R}, ${G}, ${B})` };
  };
  const show = (v: { hex: string; rgb: string }) => {
    $('#swatch').style.background = v.hex;
    $('#value').textContent = `${v.hex}  ${v.rgb}`;
  };
  let locked = 0;
  canvas.addEventListener('mousemove', e => Date.now() > locked && show(at(e)));
  canvas.addEventListener('click', async e => {
    const v = at(e);
    show(v);
    locked = Date.now() + 1500;
    await navigator.clipboard.writeText(v.hex).catch(() => {});
    $('#value').textContent += '  ✓ ' + T('kopyalandı', 'copied');
  });
})();
