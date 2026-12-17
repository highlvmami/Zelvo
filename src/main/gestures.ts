import crypto from 'node:crypto';
import type { WebContents } from 'electron';
import { settings } from './settings-service';

// H4 mouse gestures. A small script runs in an isolated world of the page, so the site cannot see or
// call it. It reports finished gestures through a console line that carries a per-page secret token.
const TOKEN = crypto.randomBytes(12).toString('hex');
const WORLD = 1012;
// The callback is looked up per gesture, so a tab moved to another window acts on that window.
const hooked = new WeakMap<WebContents, (code: string) => void>();

function script(trail: boolean): string {
  return `(() => {
  if (window.__zg) return; window.__zg = 1;
  const MIN = 30; let pts = null, path = '', canvas = null, ctx = null, suppress = false;
  const dir = (dx, dy) => Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
  let ax = 0, ay = 0;
  const draw = (x, y) => {
    if (!${trail}) return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio;
      canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none';
      document.documentElement.appendChild(canvas);
      ctx = canvas.getContext('2d'); ctx.scale(devicePixelRatio, devicePixelRatio);
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(91,95,239,.75)';
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    }
    ctx.lineTo(x, y); ctx.stroke();
  };
  const end = () => { pts = null; if (canvas) { canvas.remove(); canvas = null; } };
  addEventListener('mousedown', e => { if (e.button === 2) { pts = [{ x: e.clientX, y: e.clientY }]; path = ''; ax = e.clientX; ay = e.clientY; } else end(); }, true);
  addEventListener('mousemove', e => {
    if (!pts || !(e.buttons & 2)) return;
    const dx = e.clientX - ax, dy = e.clientY - ay;
    if (Math.abs(dx) < MIN && Math.abs(dy) < MIN) { if (canvas) draw(e.clientX, e.clientY); return; }
    const d = dir(dx, dy); if (path[path.length - 1] !== d && path.length < 6) path += d;
    ax = e.clientX; ay = e.clientY; pts.push({ x: ax, y: ay }); draw(ax, ay);
  }, true);
  addEventListener('mouseup', e => {
    if (e.button !== 2 || !pts) return;
    if (path) { suppress = true; console.debug('${TOKEN}:' + path); setTimeout(() => (suppress = false), 400); }
    end();
  }, true);
  addEventListener('contextmenu', e => { if (suppress) { e.preventDefault(); e.stopImmediatePropagation(); suppress = false; } }, true);
  addEventListener('blur', end);
})();`;
}

export function installGestures(wc: WebContents, run: (code: string) => void): void {
  if (!settings.get<boolean>('gestures.enabled')) return;
  if (!/^(https?|file):/.test(wc.getURL())) return;
  const first = !hooked.has(wc);
  hooked.set(wc, run);
  if (first) {
    wc.on('console-message', (e: unknown, ...rest: unknown[]) => {
      const msg = String((e as { message?: string }).message ?? rest[1] ?? '');
      if (msg.startsWith(TOKEN + ':') && settings.get<boolean>('gestures.enabled')) hooked.get(wc)?.(msg.slice(TOKEN.length + 1));
    });
  }
  wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: script(settings.get<boolean>('gestures.trail')) }]).catch(() => {});
}
