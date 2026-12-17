import type { WebContents } from 'electron';

// Small page tools that run in an isolated world, so the site cannot see or call them.
const WORLD = 1022;

async function run<T>(wc: WebContents, code: string): Promise<T | undefined> {
  if (!/^(https?|file):/.test(wc.getURL())) return undefined;
  try {
    return (await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `(() => { ${code} })()` }], true)) as T;
  } catch {
    return undefined;
  }
}

/** C1: scrolls slowly until a click, a key or the wheel. */
export const autoScroll = (wc: WebContents) => run<boolean>(wc, `
  if (window.__zs) { window.__zs(); return false; }
  let timer = 0;
  const stop = () => { clearInterval(timer); window.__zs = null; for (const t of ['mousedown', 'keydown', 'wheel']) removeEventListener(t, stop, true); };
  for (const t of ['mousedown', 'keydown', 'wheel']) addEventListener(t, stop, true);
  window.__zs = stop; timer = setInterval(() => scrollBy(0, 1), 20); return true;`);

/** C2: lets text be selected and copied on pages that block it. */
export const unlockSelection = (wc: WebContents) => run<boolean>(wc, `
  if (window.__zu) return true; window.__zu = 1;
  const s = document.createElement('style');
  s.textContent = '*, *::before, *::after { user-select: text !important; -webkit-user-select: text !important; }';
  document.documentElement.appendChild(s);
  for (const t of ['copy', 'cut', 'paste', 'selectstart', 'contextmenu', 'dragstart']) window.addEventListener(t, e => e.stopImmediatePropagation(), true);
  return true;`);

/** C3: a 2x zoom that follows the pointer; Esc or the same command ends it. */
export const magnifier = (wc: WebContents) => run<boolean>(wc, `
  if (window.__zm) { window.__zm(); return false; }
  const el = document.documentElement, old = [el.style.transform, el.style.transformOrigin];
  const move = e => { el.style.transformOrigin = (e.pageX) + 'px ' + (e.pageY) + 'px'; el.style.transform = 'scale(2)'; };
  const key = e => e.key === 'Escape' && stop();
  const stop = () => { [el.style.transform, el.style.transformOrigin] = old; removeEventListener('mousemove', move, true); removeEventListener('keydown', key, true); window.__zm = null; };
  addEventListener('mousemove', move, true); addEventListener('keydown', key, true);
  el.style.transformOrigin = (scrollX + innerWidth / 2) + 'px ' + (scrollY + innerHeight / 2) + 'px'; el.style.transform = 'scale(2)';
  window.__zm = stop; return true;`);

/** H4: darkens everything around the largest video. */
export const cinema = (wc: WebContents) => run<string>(wc, `
  if (window.__zc) { window.__zc(); return 'off'; }
  const v = [...document.querySelectorAll('video')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  if (!v) return 'none';
  const parts = [0, 1, 2, 3].map(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;background:rgba(0,0,0,.9);z-index:2147483646'; document.documentElement.appendChild(d); return d; });
  let raf = 0;
  const place = () => {
    const r = v.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const t = Math.max(0, r.top), b = Math.min(H, Math.max(0, r.bottom)), l = Math.max(0, r.left), rr = Math.min(W, Math.max(0, r.right));
    const box = (d, x, y, w, h) => Object.assign(d.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
    box(parts[0], 0, 0, W, t); box(parts[1], 0, b, W, H - b); box(parts[2], 0, t, l, b - t); box(parts[3], rr, t, W - rr, b - t);
    raf = requestAnimationFrame(place);
  };
  const key = e => e.key === 'Escape' && stop();
  const stop = () => { cancelAnimationFrame(raf); parts.forEach(d => d.remove()); removeEventListener('keydown', key, true); window.__zc = null; };
  parts.forEach(d => d.addEventListener('click', stop)); addEventListener('keydown', key, true);
  place(); window.__zc = stop; return 'on';`);

/** H5: an image over the page that can be rotated and zoomed. */
export const imageViewer = (wc: WebContents, src: string) => run<boolean>(wc, `
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:2147483647;display:flex;align-items:center;justify-content:center;overflow:hidden';
  const img = document.createElement('img');
  img.src = ${JSON.stringify(src)};
  img.style.cssText = 'max-width:92vw;max-height:86vh;transition:transform .15s';
  let angle = 0, zoom = 1;
  const paint = () => (img.style.transform = 'rotate(' + angle + 'deg) scale(' + zoom + ')');
  const bar = document.createElement('div');
  bar.style.cssText = 'position:absolute;bottom:16px;left:50%;transform:translateX(-50%);display:flex;gap:8px';
  const stop = () => { box.remove(); removeEventListener('keydown', key, true); };
  for (const [label, fn] of [['⟲', () => (angle -= 90)], ['⟳', () => (angle += 90)], ['−', () => (zoom /= 1.25)], ['+', () => (zoom *= 1.25)], ['✕', stop]]) {
    const b = document.createElement('button'); b.textContent = label;
    b.style.cssText = 'font:18px sans-serif;width:44px;height:36px;border-radius:8px;border:0;background:#fff;color:#111;cursor:pointer';
    b.onclick = () => { fn(); paint(); }; bar.appendChild(b);
  }
  const key = e => e.key === 'Escape' && stop();
  addEventListener('keydown', key, true);
  box.addEventListener('wheel', e => { e.preventDefault(); zoom *= e.deltaY < 0 ? 1.1 : 0.9; paint(); }, { passive: false });
  box.addEventListener('click', e => e.target === box && stop());
  box.append(img, bar); document.documentElement.appendChild(box); return true;`);

const MEDIA = `const all = [...document.querySelectorAll('video,audio')];
  const m = all.find(e => !e.paused) || all[0];
  if (!m) return null;`;

/** H1: playback speed in steps of 0.25; 0 puts it back to normal. */
export const videoSpeed = (wc: WebContents, step: number) => run<number>(wc, `${MEDIA}
  m.playbackRate = ${step} ? Math.min(4, Math.max(0.25, m.playbackRate + ${Number(step) || 0})) : 1; return m.playbackRate;`);

/** H2: louder than 100%. Audio from another origin would go silent through Web Audio, so it is refused. */
export const volumeBoost = (wc: WebContents) => run<number | string>(wc, `${MEDIA}
  const src = m.currentSrc || '';
  if (src && !src.startsWith('blob:') && !src.startsWith('data:') && new URL(src, location.href).origin !== location.origin && !m.crossOrigin) return 'cors';
  if (!m.__zg) { const ctx = new AudioContext(), gain = ctx.createGain(); ctx.createMediaElementSource(m).connect(gain).connect(ctx.destination); m.__zg = { ctx, gain }; }
  m.__zg.ctx.resume();
  const next = { 1: 1.5, 1.5: 2, 2: 3, 3: 1 }[m.__zg.gain.gain.value] || 1;
  m.__zg.gain.gain.value = next; return Math.round(next * 100);`);

/** I5: hides common consent banners. It does not click or accept anything. */
export const COOKIE_CSS = `#onetrust-consent-sdk, #onetrust-banner-sdk, #CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay, #didomi-host, .qc-cmp2-container,
#usercentrics-root, #cmpbox, #cmpbox2, .cc-window, .cookie-banner, .cookie-consent, #cookie-banner, #cookie-consent, #cookie-law-info-bar,
#sp_message_container_1, [id^="sp_message_container_"], .fc-consent-root, #truste-consent-track, .osano-cm-window, #axeptio_overlay { display: none !important; }
html, body { overflow: auto !important; }`;

/** F6 */
export function scrollbarCss(kind: string, accent: string): string {
  const color = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5b5fef';
  if (kind === 'thin') return '::-webkit-scrollbar{width:7px;height:7px}::-webkit-scrollbar-thumb{background:rgba(128,128,128,.55);border-radius:6px}';
  if (kind === 'accent') return `::-webkit-scrollbar{width:11px;height:11px}::-webkit-scrollbar-thumb{background:${color};border-radius:6px}`;
  if (kind === 'hidden') return '::-webkit-scrollbar{display:none}';
  return '';
}
