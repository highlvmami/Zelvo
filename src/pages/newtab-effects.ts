import type { SettingsValues } from '../shared/settings';

// K7: moving backgrounds drawn on a canvas. They stop while the tab is hidden and
// stay off when animations are off or Windows asks for less motion.
interface Dot { x: number; y: number; r: number; vx: number; vy: number; p: number }
let canvas: HTMLCanvasElement | null = null;
let kind = 'off';
let speed = 1;
let dots: Dot[] = [];
let frame = 0;
let last = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function seed(w: number, h: number): void {
  const n = kind === 'stars' ? 140 : kind === 'snow' ? 110 : kind === 'bubbles' ? 36 : kind === 'lines' ? 60 : 0;
  dots = Array.from({ length: n }, () => ({
    x: Math.random() * w, y: Math.random() * h,
    r: kind === 'bubbles' ? 6 + Math.random() * 22 : kind === 'snow' ? 1 + Math.random() * 3 : 0.5 + Math.random() * 1.6,
    vx: (Math.random() - 0.5) * (kind === 'lines' ? 30 : 12), vy: kind === 'snow' ? 20 + Math.random() * 40 : kind === 'bubbles' ? -(12 + Math.random() * 30) : (Math.random() - 0.5) * 30,
    p: Math.random() * Math.PI * 2,
  }));
}

function draw(t: number): void {
  frame = 0;
  if (!canvas || kind === 'off' || document.hidden) return;
  const dt = Math.min(0.05, last ? (t - last) / 1000 : 0) * speed;
  last = t;
  const w = canvas.width;
  const h = canvas.height;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = '#ffffff';
  if (kind === 'waves') {
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.globalAlpha = 0.08 + i * 0.03;
      const base = h * (0.62 + i * 0.09);
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) c.lineTo(x, base + Math.sin(x / (160 + i * 40) + (t / 1000) * speed * (0.6 + i * 0.25)) * (18 + i * 6));
      c.lineTo(w, h);
      c.fill();
    }
  } else {
    for (const d of dots) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.p += dt * 2;
      if (kind === 'snow') d.x += Math.sin(d.p) * 0.4;
      if (d.y > h + 30) d.y = -30;
      if (d.y < -30) d.y = h + 30;
      if (d.x > w + 30) d.x = -30;
      if (d.x < -30) d.x = w + 30;
      c.globalAlpha = kind === 'stars' ? 0.35 + 0.65 * Math.abs(Math.sin(d.p)) : kind === 'bubbles' ? 0.18 : 0.75;
      c.beginPath();
      c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      if (kind === 'bubbles') {
        c.lineWidth = 1.5;
        c.stroke();
      } else c.fill();
    }
    if (kind === 'lines') {
      c.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        for (let j = i + 1; j < dots.length; j++) {
          const dist = Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y);
          if (dist > 150) continue;
          c.globalAlpha = 0.25 * (1 - dist / 150);
          c.beginPath();
          c.moveTo(dots[i].x, dots[i].y);
          c.lineTo(dots[j].x, dots[j].y);
          c.stroke();
        }
      }
    }
  }
  frame = requestAnimationFrame(draw);
}

function start(): void {
  if (!frame && canvas && kind !== 'off' && !document.hidden) {
    last = 0;
    frame = requestAnimationFrame(draw);
  }
}

function size(): void {
  if (!canvas) return;
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  seed(canvas.width, canvas.height);
}

export function applyEffect(root: HTMLElement, s: SettingsValues): void {
  const want = s['background.enabled'] === false || s['appearance.animations'] === false || reduced.matches ? 'off' : String(s['background.effect'] || 'off');
  speed = (Number(s['background.effectSpeed']) || 100) / 100;
  if (want === kind) return start();
  kind = want;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  if (kind === 'off') {
    canvas?.remove();
    canvas = null;
    return;
  }
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'bg-fx';
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    root.appendChild(canvas);
  }
  size();
  start();
}

addEventListener('resize', size);
document.addEventListener('visibilitychange', start);
