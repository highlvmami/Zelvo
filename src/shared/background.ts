import type { SettingsValues } from './settings';

export const VIDEO_RE = /\.(mp4|webm|ogv|m4v)$/i;

export interface BgPool {
  builtin: string[];
  custom: string[];
}

const HOUR = 3_600_000;

/** Picks the current background file for the source, honouring automatic rotation (B3). */
export function pickBackground(s: SettingsValues, pool?: BgPool, seed = Math.random()): { kind: 'builtin' | 'custom' | 'none'; id: string } {
  const source = s['background.source'];
  if (source !== 'builtin' && source !== 'custom') return { kind: 'none', id: '' };
  const chosen = String(source === 'builtin' ? s['background.builtin'] : s['background.custom'] || '');
  const list = pool ? (source === 'builtin' ? pool.builtin : pool.custom) : [];
  const mode = s['background.rotate'];
  if (!list.length || mode === 'off' || !mode) return { kind: source, id: chosen };
  let i = 0;
  if (mode === 'newtab') i = Math.floor(seed * list.length);
  else if (mode === 'hourly') i = Math.floor(Date.now() / HOUR);
  else if (mode === 'daily') {
    const d = new Date();
    i = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / (24 * HOUR));
  }
  return { kind: source, id: list[((i % list.length) + list.length) % list.length] };
}

function urlFor(kind: 'builtin' | 'custom' | 'none', id: string): string {
  if (!id || kind === 'none') return '';
  return kind === 'builtin' ? `zelvo://assets/backgrounds/${encodeURIComponent(id)}.svg` : `zelvo://userbg/${encodeURIComponent(id)}`;
}

export function applyBackground(root: HTMLElement, s: SettingsValues, pool?: BgPool, seed?: number): void {
  const img = root.querySelector<HTMLElement>('.bg-img');
  const dim = root.querySelector<HTMLElement>('.bg-dim');
  if (!img || !dim) return;
  const enabled = s['background.enabled'] !== false;
  root.style.display = enabled ? '' : 'none';
  if (!enabled) return;

  const pick = pickBackground(s, pool, seed);
  const url = urlFor(pick.kind, pick.id);
  const isVideo = VIDEO_RE.test(pick.id);
  const fit = String(s['background.fit']);
  const blur = Number(s['background.blur']) || 0;
  const bright = Number(s['background.brightness']) || 100;

  img.style.backgroundColor = String(s['background.color'] || '#1E293B');
  img.style.filter = `blur(${blur}px) brightness(${bright}%)`;
  img.style.transform = blur > 0 ? 'scale(1.06)' : '';
  dim.style.background = `rgba(0,0,0,${(Number(s['background.dim']) || 0) / 100})`;

  let video = img.querySelector('video');
  if (isVideo) {
    img.style.backgroundImage = 'none';
    if (!video) {
      video = document.createElement('video');
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      img.appendChild(video);
    }
    video.muted = s['background.videoMuted'] !== false;
    video.style.objectFit = fit === 'contain' ? 'contain' : fit === 'stretch' ? 'fill' : fit === 'center' ? 'none' : 'cover';
    if (video.getAttribute('src') !== url) {
      video.src = url;
      video.play().catch(() => {});
    }
    return;
  }
  video?.remove();
  img.style.backgroundImage = url ? `url("${url}")` : 'none';
  img.style.backgroundSize = fit === 'cover' ? 'cover' : fit === 'contain' ? 'contain' : fit === 'stretch' ? '100% 100%' : 'auto';
  img.style.backgroundRepeat = fit === 'tile' ? 'repeat' : 'no-repeat';
  img.style.backgroundPosition = fit === 'tile' ? 'top left' : 'center';
}

export function applyTheme(s: SettingsValues): void {
  const r = document.documentElement;
  r.style.setProperty('--accent', String(s['appearance.accent'] || '#5B5FEF'));
  r.style.setProperty('--radius', `${Number(s['appearance.roundedCorners'] ?? 10)}px`);
  r.style.setProperty('--ui-alpha', String((Number(s['appearance.uiOpacity']) || 100) / 100));
  r.classList.toggle('no-anim', s['appearance.animations'] === false);
  r.classList.toggle('compact', s['appearance.compact'] === true);
  r.lang = String(s['general.language'] || 'tr');
}
