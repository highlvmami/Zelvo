import { api, boot, lang, $, esc } from './common';
import { icon } from '../shared/icons';

// E2 screenshot editor: pen, highlighter, arrow, rectangle, text, pixelate and crop on top of the captured image.
type Tool = 'pen' | 'mark' | 'arrow' | 'rect' | 'text' | 'blur' | 'crop';
interface Shape { tool: Tool; color: string; size: number; pts: { x: number; y: number }[]; text?: string }
interface ShotData { data: string; title: string; url: string }

const cv = $<HTMLCanvasElement>('#cv');
const ctx = cv.getContext('2d')!;
const txt = $<HTMLTextAreaElement>('#txt');
const img = new Image();
let shapes: Shape[] = [];
let redo: Shape[] = [];
let crop: { x: number; y: number; w: number; h: number } | null = null;
let tool: Tool = 'arrow';
let color = '#ef4444';
let size = 5;
let drawing: Shape | null = null;
let title = 'zelvo';
let scale = 1;

const T = (tr: string, en: string) => (lang === 'tr' ? tr : en);
const TOOLS: [Tool, string, string, string][] = [
  ['arrow', 'arrowTool', 'Ok', 'Arrow'], ['pen', 'edit', 'Kalem', 'Pen'], ['mark', 'marker', 'Fosforlu kalem', 'Highlighter'], ['rect', 'square', 'Dikdörtgen', 'Rectangle'],
  ['text', 'type', 'Yazı', 'Text'], ['blur', 'grid', 'Bulanıklaştır', 'Pixelate'], ['crop', 'crop', 'Kırp', 'Crop'],
];
const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#8b5cf6', '#111827', '#ffffff'];

function bar(): void {
  $('#tools').innerHTML = TOOLS.map(([id, ic, tr, en]) => `<button class="tool${tool === id ? ' on' : ''}" data-tool="${id}" title="${esc(T(tr, en))}">${icon(ic, 18)}</button>`).join('');
  $('#colors').innerHTML = COLORS.map(c => `<button class="sw${c === color ? ' on' : ''}" data-color="${c}" style="background:${c};border-color:${c === '#ffffff' ? '#ccc' : c}"></button>`).join('');
  $('#hist').innerHTML = `<button class="tool" id="undo" title="${T('Geri al (Ctrl+Z)', 'Undo (Ctrl+Z)')}" ${shapes.length || crop ? '' : 'disabled'}>${icon('back', 18)}</button><button class="tool" id="redo" title="${T('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')}" ${redo.length ? '' : 'disabled'}>${icon('forward', 18)}</button>`;
  $('#copy').innerHTML = `${icon('file')} ${T('Kopyala', 'Copy')}`;
  $('#save').innerHTML = `${icon('download')} ${T('Kaydet', 'Save')}`;
}

function arrow(c: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, w: number): void {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const head = Math.max(12, w * 3.2);
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x - Math.cos(ang) * head * 0.6, b.y - Math.sin(ang) * head * 0.6);
  c.stroke();
  c.beginPath();
  c.moveTo(b.x, b.y);
  c.lineTo(b.x - head * Math.cos(ang - 0.45), b.y - head * Math.sin(ang - 0.45));
  c.lineTo(b.x - head * Math.cos(ang + 0.45), b.y - head * Math.sin(ang + 0.45));
  c.closePath();
  c.fill();
}

function pixelate(c: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }): void {
  if (r.w < 2 || r.h < 2) return;
  const block = Math.max(6, Math.round(Math.min(r.w, r.h) / 12));
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.round(r.w / block));
  tmp.height = Math.max(1, Math.round(r.h / block));
  tmp.getContext('2d')!.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, tmp.width, tmp.height);
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(tmp, 0, 0, tmp.width, tmp.height, r.x, r.y, r.w, r.h);
  c.restore();
}

const rectOf = (s: Shape) => {
  const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
};

function drawShape(c: CanvasRenderingContext2D, s: Shape): void {
  c.save();
  c.strokeStyle = c.fillStyle = s.color;
  c.lineWidth = s.size;
  c.lineCap = c.lineJoin = 'round';
  if (s.tool === 'pen' || s.tool === 'mark') {
    if (s.tool === 'mark') {
      c.globalAlpha = 0.35;
      c.lineWidth = s.size * 4;
      c.lineCap = 'square';
    }
    c.beginPath();
    s.pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  } else if (s.tool === 'arrow' && s.pts.length > 1) arrow(c, s.pts[0], s.pts[s.pts.length - 1], s.size);
  else if (s.tool === 'rect') {
    const r = rectOf(s);
    c.strokeRect(r.x, r.y, r.w, r.h);
  } else if (s.tool === 'blur') pixelate(c, rectOf(s));
  else if (s.tool === 'text' && s.text) {
    c.font = `600 ${Math.round(12 + s.size * 2.4)}px system-ui, sans-serif`;
    c.textBaseline = 'top';
    s.text.split('\n').forEach((line, i) => c.fillText(line, s.pts[0].x, s.pts[0].y + i * (14 + s.size * 2.6)));
  }
  c.restore();
}

function render(): void {
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0);
  for (const s of shapes) drawShape(ctx, s);
  if (drawing && drawing.tool !== 'crop') drawShape(ctx, drawing);
  const cr = drawing?.tool === 'crop' ? rectOf(drawing) : crop;
  if (cr) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.rect(0, 0, cv.width, cv.height);
    ctx.rect(cr.x, cr.y, cr.w, cr.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cr.x, cr.y, cr.w, cr.h);
    ctx.restore();
  }
  bar();
}

function point(e: MouseEvent): { x: number; y: number } {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
}

function commitText(): void {
  if (txt.hidden) return;
  const v = txt.value.trim();
  if (v) shapes.push({ tool: 'text', color, size, pts: [{ x: Number(txt.dataset.x), y: Number(txt.dataset.y) }], text: v });
  txt.hidden = true;
  txt.value = '';
  redo = [];
  render();
}

cv.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  const p = point(e);
  if (tool === 'text') {
    commitText();
    const r = cv.getBoundingClientRect();
    const stage = $('#stage').getBoundingClientRect();
    txt.hidden = false;
    txt.style.left = e.clientX - stage.left + $('#stage').scrollLeft + 'px';
    txt.style.top = e.clientY - stage.top + $('#stage').scrollTop + 'px';
    txt.style.color = color;
    txt.style.fontSize = Math.round((12 + size * 2.4) * scale) + 'px';
    txt.dataset.x = String(p.x);
    txt.dataset.y = String(p.y);
    void r;
    setTimeout(() => txt.focus(), 0);
    return;
  }
  drawing = { tool, color, size, pts: [p] };
});
window.addEventListener('mousemove', e => {
  if (!drawing) return;
  const p = point(e);
  if (drawing.tool === 'pen' || drawing.tool === 'mark') drawing.pts.push(p);
  else drawing.pts[1] = p;
  render();
});
window.addEventListener('mouseup', () => {
  if (!drawing) return;
  const d = drawing;
  drawing = null;
  if (d.pts.length > 1) {
    if (d.tool === 'crop') {
      const r = rectOf(d);
      if (r.w > 8 && r.h > 8) crop = r;
    } else shapes.push(d);
    redo = [];
  }
  render();
});
txt.addEventListener('keydown', e => {
  if (e.key === 'Escape') { txt.value = ''; commitText(); }
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(); }
});
txt.addEventListener('blur', commitText);

document.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const tb = t.closest<HTMLElement>('[data-tool]');
  if (tb) {
    commitText();
    tool = tb.dataset.tool as Tool;
    return bar();
  }
  const sw = t.closest<HTMLElement>('[data-color]');
  if (sw) {
    color = sw.dataset.color!;
    return bar();
  }
  if (t.closest('#undo')) undo();
  if (t.closest('#redo')) redoOne();
});

function undo(): void {
  if (shapes.length) redo.push(shapes.pop()!);
  else crop = null;
  render();
}
function redoOne(): void {
  if (redo.length) shapes.push(redo.pop()!);
  render();
}
document.addEventListener('keydown', e => {
  if (!txt.hidden) return;
  if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redoOne(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copy(); }
});
$<HTMLInputElement>('#size').addEventListener('input', e => (size = Number((e.target as HTMLInputElement).value)));

function exportData(): string {
  const out = document.createElement('canvas');
  const r = crop ?? { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  out.width = Math.round(r.w);
  out.height = Math.round(r.h);
  const c = out.getContext('2d')!;
  c.translate(-r.x, -r.y);
  c.drawImage(img, 0, 0);
  for (const s of shapes) drawShape(c, s);
  return out.toDataURL('image/png');
}

function flash(m: string): void {
  $('#msg').textContent = m;
  setTimeout(() => ($('#msg').textContent = ''), 2200);
}
async function copy(): Promise<void> {
  commitText();
  await api.invoke('shot.copy', exportData());
  flash(T('Panoya kopyalandı', 'Copied to clipboard'));
}
$('#copy').addEventListener('click', copy);
$('#save').addEventListener('click', async () => {
  commitText();
  if (await api.invoke<boolean>('shot.save', exportData(), title)) flash(T('Kaydedildi', 'Saved'));
});

function fit(): void {
  const avail = $('#stage').clientWidth - 48;
  scale = Math.min(1, avail / img.naturalWidth);
  cv.style.width = img.naturalWidth * scale + 'px';
  cv.style.height = img.naturalHeight * scale + 'px';
}
window.addEventListener('resize', fit);

(async () => {
  await boot();
  const id = new URLSearchParams(location.search).get('id') ?? '';
  const data = await api.invoke<ShotData | null>('shot.get', id);
  document.title = T('Ekran görüntüsü', 'Screenshot');
  if (!data) {
    $('#stage').innerHTML = `<div class="empty">${esc(T('Görüntü artık yok. Yeni bir ekran görüntüsü alın.', 'The image is no longer available. Take a new screenshot.'))}</div>`;
    bar();
    return;
  }
  title = (data.title || 'zelvo') + ' ' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  img.onload = () => {
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    fit();
    render();
  };
  img.src = data.data;
})();
