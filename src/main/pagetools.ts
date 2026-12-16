import crypto from 'node:crypto';
import fs from 'node:fs';
import { BrowserWindow, clipboard, ClipboardItem, dialog, nativeImage, type WebContents } from 'electron';
import QRCode from 'qrcode';

const WORLD = 1998;

// ---------------------------------------------------------------- hand-off store
// Short-lived data passed from the main process to an internal page (screenshots, reader content).
const handoff = new Map<string, { data: unknown; at: number }>();

export function putHandoff(data: unknown): string {
  const id = crypto.randomUUID();
  handoff.set(id, { data, at: Date.now() });
  // Keep the store small: drop entries older than an hour, and never keep more than 20.
  for (const [k, v] of handoff) if (Date.now() - v.at > 3_600_000 || handoff.size > 20) handoff.delete(k);
  return id;
}

export function getHandoff<T>(id: string): T | null {
  return (handoff.get(id)?.data as T) ?? null;
}

// ---------------------------------------------------------------- E2 screenshots
export interface Shot {
  data: string;
  title: string;
  url: string;
}

const MAX_FULL_HEIGHT = 16000;

export async function captureVisible(wc: WebContents): Promise<Shot> {
  const img = await wc.capturePage();
  return { data: img.toDataURL(), title: wc.getTitle(), url: wc.getURL() };
}

/** Full-page capture through the DevTools protocol (falls back to the visible area if DevTools is busy). */
export async function captureFull(wc: WebContents): Promise<Shot> {
  const dbg = wc.debugger;
  if (dbg.isAttached()) return captureVisible(wc);
  try {
    dbg.attach('1.3');
    const metrics = (await dbg.sendCommand('Page.getLayoutMetrics')) as { cssContentSize: { width: number; height: number } };
    const width = Math.ceil(metrics.cssContentSize.width);
    const height = Math.min(MAX_FULL_HEIGHT, Math.ceil(metrics.cssContentSize.height));
    const res = (await dbg.sendCommand('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true, fromSurface: true, clip: { x: 0, y: 0, width, height, scale: 1 },
    })) as { data: string };
    return { data: 'data:image/png;base64,' + res.data, title: wc.getTitle(), url: wc.getURL() };
  } catch {
    return captureVisible(wc);
  } finally {
    try {
      if (dbg.isAttached()) dbg.detach();
    } catch {
      /* ignore */
    }
  }
}

export async function saveImage(win: BrowserWindow, dataUrl: string, name: string): Promise<boolean> {
  const safe = (name || 'zelvo').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'zelvo';
  const r = await dialog.showSaveDialog(win, { defaultPath: safe + '.png', filters: [{ name: 'PNG', extensions: ['png'] }, { name: 'JPEG', extensions: ['jpg'] }] });
  if (r.canceled || !r.filePath) return false;
  const img = nativeImage.createFromDataURL(dataUrl);
  fs.writeFileSync(r.filePath, /\.jpe?g$/i.test(r.filePath) ? img.toJPEG(92) : img.toPNG());
  return true;
}

export async function copyImage(dataUrl: string): Promise<void> {
  const png = nativeImage.createFromDataURL(dataUrl).toPNG();
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })]);
}

// ---------------------------------------------------------------- E3 reader mode
export interface Article {
  title: string;
  byline: string;
  site: string;
  html: string;
  url: string;
  lang: string;
  minutes: number;
}

// Runs in an isolated world: the page cannot see or tamper with this code's variables.
const EXTRACT = `(() => {
  const doc = document;
  const meta = n => (doc.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]') || {}).content || '';
  const textLen = el => (el.textContent || '').trim().length;
  const linkDensity = el => {
    const t = textLen(el) || 1;
    let l = 0;
    el.querySelectorAll('a').forEach(a => (l += textLen(a)));
    return l / t;
  };
  const scores = new Map();
  const bad = /comment|footer|footnote|masthead|sidebar|sponsor|ad-|advert|promo|related|share|social|nav|menu|cookie|subscribe|newsletter|popup/i;
  doc.querySelectorAll('p, pre, blockquote, li > p').forEach(p => {
    const len = textLen(p);
    if (len < 30) return;
    const s = 1 + (p.textContent.match(/[,،、]/g) || []).length + Math.min(3, len / 100);
    let el = p.parentElement, f = 1;
    for (let d = 0; el && d < 3; d++, el = el.parentElement, f /= 2) {
      if (el === doc.body) break;
      const sig = (el.className || '') + ' ' + (el.id || '');
      const pen = typeof sig === 'string' && bad.test(sig) ? 0.3 : 1;
      scores.set(el, (scores.get(el) || 0) + s * f * pen);
    }
  });
  let best = null, bestScore = 0;
  for (const [el, s] of scores) {
    const v = s * (1 - linkDensity(el));
    if (v > bestScore) { bestScore = v; best = el; }
  }
  const art = doc.querySelector('article');
  if (!best || (art && textLen(art) > textLen(best) * 1.4 && linkDensity(art) < 0.3)) best = art || best || doc.body;
  const root = best.cloneNode(true);
  root.querySelectorAll('script,style,noscript,iframe,form,button,input,select,textarea,nav,aside,footer,svg,canvas,video,audio,object,embed,[hidden],[aria-hidden="true"]').forEach(n => n.remove());
  root.querySelectorAll('*').forEach(n => {
    const sig = (typeof n.className === 'string' ? n.className : '') + ' ' + (n.id || '');
    if (n.parentNode && bad.test(sig) && !/^(p|h[1-6]|li|pre|blockquote)$/i.test(n.tagName) && linkDensity(n) > 0.4) n.remove();
  });
  root.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.currentSrc || img.src || '';
    if (src) img.setAttribute('src', new URL(src, location.href).href);
    img.removeAttribute('srcset');
  });
  root.querySelectorAll('a[href]').forEach(a => a.setAttribute('href', new URL(a.getAttribute('href'), location.href).href));
  const title = meta('og:title') || (doc.querySelector('h1') || {}).textContent || doc.title;
  const words = (root.textContent || '').trim().split(/\\s+/).length;
  return {
    title: String(title).trim().slice(0, 300),
    byline: meta('author') || meta('article:author') || '',
    site: meta('og:site_name') || location.hostname,
    html: root.innerHTML.slice(0, 2000000),
    url: location.href,
    lang: doc.documentElement.lang || '',
    minutes: Math.max(1, Math.round(words / 220)),
  };
})()`;

export async function extractArticle(wc: WebContents): Promise<Article | null> {
  if (!/^https?:/.test(wc.getURL())) return null;
  try {
    const a = (await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: EXTRACT }])) as Article;
    return a && a.html && a.html.length > 200 ? a : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- F1–F3 media
const MEDIA_HELPERS = `
  window.__zelvoMedia = window.__zelvoMedia || (() => {
    const st = { rate: 1, vol: 1, nodes: new WeakMap(), ctx: null };
    const apply = m => {
      if (st.rate !== 1 || m.playbackRate !== 1) m.playbackRate = st.rate;
      if (st.vol > 1 || st.nodes.has(m)) {
        try {
          if (!st.ctx) st.ctx = new AudioContext();
          let g = st.nodes.get(m);
          if (!g) {
            const src = st.ctx.createMediaElementSource(m);
            g = st.ctx.createGain();
            src.connect(g).connect(st.ctx.destination);
            st.nodes.set(m, g);
          }
          g.gain.value = st.vol;
          if (st.ctx.state === 'suspended') st.ctx.resume();
        } catch (e) { m.volume = Math.min(1, st.vol); }
      } else if (st.touched) m.volume = st.vol;
    };
    const all = () => document.querySelectorAll('video, audio').forEach(apply);
    document.addEventListener('play', e => { if (e.target instanceof HTMLMediaElement) apply(e.target); }, true);
    document.addEventListener('loadedmetadata', e => { if (e.target instanceof HTMLMediaElement) apply(e.target); }, true);
    return { set(rate, vol) { if (vol !== 1) st.touched = true; st.rate = rate; st.vol = vol; all(); }, count: () => document.querySelectorAll('video, audio').length };
  })();
`;

export async function applyMedia(wc: WebContents, rate: number, volume: number): Promise<void> {
  try {
    await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: MEDIA_HELPERS + `window.__zelvoMedia.set(${Number(rate) || 1}, ${Number(volume) || 0});` }]);
  } catch {
    /* page not ready */
  }
}

export async function togglePip(wc: WebContents): Promise<boolean> {
  const code = `(async () => {
    if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return true; }
    const vids = [...document.querySelectorAll('video')].filter(v => v.readyState > 0 && !v.disablePictureInPicture);
    vids.sort((a, b) => (b.paused ? 0 : 1) - (a.paused ? 0 : 1) || b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
    if (!vids[0]) return false;
    await vids[0].requestPictureInPicture();
    return true;
  })()`;
  try {
    return !!(await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- E6 QR code
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#111827', light: '#ffffff' } });
}
