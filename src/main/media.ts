import type { WebContents } from 'electron';

// M1/M2: controls for the video or audio on a page, run in an isolated world.
const WORLD = 1020;

/** The element the user most likely means: a playing one, else the largest. */
const PICK = `const all = [...document.querySelectorAll('video,audio')];
  const area = e => e.clientWidth * e.clientHeight;
  const m = all.filter(e => !e.paused).sort((a, b) => area(b) - area(a))[0] || all.sort((a, b) => area(b) - area(a))[0];`;

async function run<T>(wc: WebContents, body: string): Promise<T | undefined> {
  try {
    return (await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `(() => { ${PICK} if (!m) return null; ${body} })()` }], true)) as T;
  } catch {
    return undefined;
  }
}

export interface MediaState { paused: boolean; time: number; duration: number }

export const mediaState = (wc: WebContents) => run<MediaState | null>(wc, `return { paused: m.paused, time: m.currentTime, duration: Number.isFinite(m.duration) ? m.duration : 0 };`);
export const mediaToggle = (wc: WebContents) => run(wc, `if (m.paused) m.play(); else m.pause(); return true;`);
export const mediaSeek = (wc: WebContents, seconds: number) => run(wc, `m.currentTime = Math.max(0, m.currentTime + ${Number(seconds) || 0}); return true;`);
/** One frame at an assumed 30 per second; pages do not tell the real rate. */
export const mediaFrame = (wc: WebContents, dir: 1 | -1) => run(wc, `m.pause(); m.currentTime = Math.max(0, m.currentTime + ${dir} / 30); return true;`);

/** A-B repeat: 'a' marks the start, 'b' the end and starts looping, 'off' stops. */
export const mediaLoop = (wc: WebContents, point: 'a' | 'b' | 'off') => run<string>(wc, `
  const s = m.__zab || (m.__zab = {});
  if ('${point}' === 'off') { m.removeEventListener('timeupdate', s.fn); delete m.__zab; return 'off'; }
  if ('${point}' === 'a') { s.a = m.currentTime; return 'a'; }
  if (s.a === undefined || m.currentTime <= s.a) return 'no-a';
  s.b = m.currentTime;
  m.removeEventListener('timeupdate', s.fn);
  s.fn = () => { if (m.currentTime >= s.b || m.currentTime < s.a - 0.5) m.currentTime = s.a; };
  m.addEventListener('timeupdate', s.fn);
  m.currentTime = s.a;
  return 'loop';`);

/** Where the video is on screen, for a screenshot of just that area. */
export const videoRect = (wc: WebContents) => run<{ x: number; y: number; width: number; height: number } | null>(wc, `
  if (m.tagName !== 'VIDEO') return null;
  const r = m.getBoundingClientRect();
  const x = Math.max(0, r.left), y = Math.max(0, r.top);
  const width = Math.min(innerWidth, r.right) - x, height = Math.min(innerHeight, r.bottom) - y;
  return width > 4 && height > 4 ? { x, y, width, height } : null;`);
