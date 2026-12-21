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
  else if (mode === 'slide') i = Math.floor(Date.now() / (Math.max(5, Number(s['background.slideSeconds']) || 30) * 1000));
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
  const gradient = s['background.source'] === 'gradient';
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
  img.style.backgroundImage = gradient ? `linear-gradient(${Number(s['background.angle'] ?? 135)}deg, ${s['background.color'] || '#1E293B'}, ${s['background.color2'] || '#5B5FEF'})` : url ? `url("${url}")` : 'none';
  img.style.backgroundSize = gradient ? 'cover' : fit === 'cover' ? 'cover' : fit === 'contain' ? 'contain' : fit === 'stretch' ? '100% 100%' : 'auto';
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
  // O2: icon size and interface font.
  r.style.setProperty('--icon', `${Number(s['appearance.iconSize']) || 18}px`);
  const fonts: Record<string, string> = { arial: 'Arial', verdana: 'Verdana', trebuchet: '"Trebuchet MS"', georgia: 'Georgia', consolas: 'Consolas' };
  const font = fonts[String(s['appearance.font'])];
  if (font) r.style.setProperty('--font', `${font}, sans-serif`);
  else r.style.removeProperty('--font');
  // K12: the icon set is drawn by CSS from the same paths.
  r.dataset.icons = String(s['appearance.iconSet'] || 'normal');
  // O1: the user's own colors replace the light/dark palette.
  const custom = s['appearance.customColors'] === true;
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ');
  const text = String(s['appearance.colorText'] || '#F1F5F9');
  const vars: [string, string][] = [
    ['--bg', rgb(String(s['appearance.colorFrame'] || '#1E293B'))], ['--tab-active', rgb(String(s['appearance.colorTab'] || '#334155'))],
    ['--panel', rgb(String(s['appearance.colorPanel'] || '#0F172A'))], ['--text', text],
    ['--muted', `color-mix(in srgb, ${text} 65%, transparent)`], ['--hover', `color-mix(in srgb, ${text} 10%, transparent)`], ['--border', `color-mix(in srgb, ${text} 16%, transparent)`],
  ];
  for (const [name, value] of vars) {
    if (custom) r.style.setProperty(name, value);
    else r.style.removeProperty(name);
  }
}
