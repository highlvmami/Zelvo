import { api, boot, onSettings, lang, $ } from './common';

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
const canvas = $<HTMLCanvasElement>('#c');
const g = canvas.getContext('2d')!;
let tool = 'pen';
let history: ImageData[] = [];
let last: { x: number; y: number } | null = null;

function render(): void {
  document.title = T('Çizim ve not', 'Draw and annotate');
  const names: Record<string, string> = { pen: T('Kalem', 'Pen'), mark: T('Fosforlu', 'Highlighter'), text: T('Yazı', 'Text') };
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) {
    b.textContent = names[b.dataset.tool!];
    b.classList.toggle('on', b.dataset.tool === tool);
  }
  $('#undo').textContent = T('Geri al', 'Undo');
  $('#save').textContent = T('PNG olarak kaydet', 'Save as PNG');
  $<HTMLInputElement>('#text').placeholder = T('Yazıyı yaz, sonra resme tıkla', 'Type, then click the image');
}

const point = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height };
};

canvas.addEventListener('pointerdown', e => {
  if (!canvas.width) return;
  history = [...history.slice(-19), g.getImageData(0, 0, canvas.width, canvas.height)];
  const p = point(e);
  const color = $<HTMLInputElement>('#color').value;
  if (tool === 'text') {
    g.globalAlpha = 1;
    g.fillStyle = color;
    g.font = `600 ${Math.max(16, Math.round(canvas.width / 70))}px system-ui`;
    g.fillText($<HTMLInputElement>('#text').value, p.x, p.y);
    return;
  }
  last = p;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!last) return;
  const p = point(e);
  g.strokeStyle = $<HTMLInputElement>('#color').value;
  g.lineCap = 'round';
  g.lineWidth = (tool === 'mark' ? 18 : 3) * (canvas.width / Math.max(1, canvas.clientWidth));
  g.globalAlpha = tool === 'mark' ? 0.12 : 1;
  g.beginPath();
  g.moveTo(last.x, last.y);
  g.lineTo(p.x, p.y);
  g.stroke();
  g.globalAlpha = 1;
  last = p;
});
canvas.addEventListener('pointerup', () => (last = null));
$('#bar').addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]');
  if (t) {
    tool = t.dataset.tool!;
    render();
  }
});
$('#undo').addEventListener('click', () => {
  const prev = history.pop();
  if (prev) g.putImageData(prev, 0, 0);
});
$('#save').addEventListener('click', async () => {
  $('#msg').textContent = (await api.invoke<boolean>('annotate.save', canvas.toDataURL('image/png'))) ? T('Kaydedildi.', 'Saved.') : '';
});
onSettings(render);
(async () => {
  await boot();
  const url = await api.invoke<string>('annotate.image');
  if (!url) {
    $('#msg').textContent = T('Bir sayfa, PDF ya da görsel açıkken Menü → Araçlar → “Üzerine çiz” de.', 'Open a page, PDF or image, then Menu → Tools → “Draw on it”.');
    return;
  }
  const img = new Image();
  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;
    g.drawImage(img, 0, 0);
  };
  img.src = url;
})();
