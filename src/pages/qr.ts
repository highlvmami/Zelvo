import jsQR from 'jsqr';
import { api, boot, lang, $, esc } from './common';

// D3: reads a QR code from a picture of the page you were on, or from a picture file.
const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);

async function read(src: string): Promise<void> {
  const img = $<HTMLImageElement>('#img');
  img.src = src;
  img.hidden = false;
  await img.decode();
  const c = document.createElement('canvas');
  // Very large pictures are made smaller; QR codes stay readable.
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const found: string[] = [];
  // jsQR finds one code at a time, so each one found is painted over and the picture is read again.
  for (let i = 0; i < 6; i++) {
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const r = jsQR(d.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
    if (!r) break;
    found.push(r.data);
    const xs = [r.location.topLeftCorner, r.location.topRightCorner, r.location.bottomLeftCorner, r.location.bottomRightCorner];
    const x0 = Math.min(...xs.map(p => p.x)), y0 = Math.min(...xs.map(p => p.y)), x1 = Math.max(...xs.map(p => p.x)), y1 = Math.max(...xs.map(p => p.y));
    ctx.fillStyle = '#fff';
    ctx.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
  }
  $('#out').innerHTML = found.map((t, i) => `<div class="card res"><code>${esc(t)}</code>${/^https?:\/\//i.test(t) ? `<button class="btn primary" data-open="${i}">${T('Aç', 'Open')}</button>` : ''}<button class="btn" data-copy="${i}">${T('Kopyala', 'Copy')}</button></div>`).join('')
    || `<p>${T('Bu görüntüde QR kod bulunamadı. Kodu büyütüp yeniden dene ya da resim dosyası seç.', 'No QR code found in this picture. Zoom in and try again, or pick a picture file.')}</p>`;
  $('#out').onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const text = found[Number(b.dataset.open ?? b.dataset.copy)];
    if (b.dataset.open !== undefined) api.invoke('qr.open', text);
    else api.invoke('clipboard.write', text);
  };
}

$('#pick').addEventListener('change', () => {
  const f = $<HTMLInputElement>('#pick').files?.[0];
  if (f) read(URL.createObjectURL(f));
});

(async () => {
  await boot();
  document.title = $('#h').textContent = T('QR kod okuyucu', 'QR code reader');
  $('#pick-t').textContent = T('Resim dosyası seç', 'Pick a picture file');
  $('#hint').textContent = T('Görüntü bu bilgisayarda okunur, hiçbir yere gönderilmez. Bağlantılar sen "Aç" demeden açılmaz.', 'The picture is read on this computer and sent nowhere. Links open only when you press "Open".');
  const id = new URLSearchParams(location.search).get('id');
  const shot = id ? await api.invoke<{ data: string } | null>('shot.get', id) : null;
  if (shot) read(shot.data);
})();
