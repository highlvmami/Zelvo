import type { SettingsValues } from './settings';

/** Builds the CSS for the background layers from settings. Used by the UI and the new tab page. */
export function backgroundCss(s: SettingsValues): { image: string; size: string; repeat: string; position: string; filter: string; dim: number; color: string } {
  const source = s['background.source'];
  let image = 'none';
  if (source === 'builtin' && s['background.builtin']) image = `url("zelvo://assets/backgrounds/${encodeURIComponent(String(s['background.builtin']))}.svg")`;
  if (source === 'custom' && s['background.custom']) image = `url("zelvo://userbg/${encodeURIComponent(String(s['background.custom']))}")`;
  const fit = String(s['background.fit']);
  const size = fit === 'cover' ? 'cover' : fit === 'contain' ? 'contain' : fit === 'stretch' ? '100% 100%' : 'auto';
  const repeat = fit === 'tile' ? 'repeat' : 'no-repeat';
  const blur = Number(s['background.blur']) || 0;
  const bright = Number(s['background.brightness']) || 100;
  return {
    image,
    size,
    repeat,
    position: fit === 'tile' ? 'top left' : 'center',
    filter: `blur(${blur}px) brightness(${bright}%)`,
    dim: (Number(s['background.dim']) || 0) / 100,
    color: String(s['background.color'] || '#1E293B'),
  };
}

export function applyBackground(root: HTMLElement, s: SettingsValues): void {
  const img = root.querySelector<HTMLElement>('.bg-img');
  const dim = root.querySelector<HTMLElement>('.bg-dim');
  if (!img || !dim) return;
  const enabled = s['background.enabled'] !== false;
  root.style.display = enabled ? '' : 'none';
  if (!enabled) return;
  const css = backgroundCss(s);
  img.style.backgroundColor = css.color;
  img.style.backgroundImage = css.image;
  img.style.backgroundSize = css.size;
  img.style.backgroundRepeat = css.repeat;
  img.style.backgroundPosition = css.position;
  img.style.filter = css.filter;
  // scale slightly so blurred edges do not show
  img.style.transform = Number(s['background.blur']) > 0 ? 'scale(1.06)' : '';
  dim.style.background = `rgba(0,0,0,${css.dim})`;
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
