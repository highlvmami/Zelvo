import type { SettingsValues } from './settings';

/** K1: the settings that make up one saved theme. Toolbar order, sounds, cards and behaviour are not part of it. */
export const LOOK_KEYS = [
  'appearance.theme', 'appearance.accent', 'appearance.customColors', 'appearance.colorFrame', 'appearance.colorTab', 'appearance.colorPanel', 'appearance.colorText',
  'appearance.tabShape', 'appearance.tabEffect', 'appearance.glass', 'appearance.roundedCorners', 'appearance.font', 'appearance.iconSet', 'appearance.uiOpacity',
  'background.enabled', 'background.autoColor', 'background.source', 'background.builtin', 'background.custom', 'background.color', 'background.color2', 'background.angle', 'background.fit',
  'background.blur', 'background.dim', 'background.brightness', 'background.behindUI', 'background.effect', 'background.effectSpeed',
  'newtab.font', 'newtab.textSize', 'newtab.ownText', 'newtab.textColor', 'newtab.cardOpacity', 'newtab.searchShape', 'newtab.tileShape',
];

export interface SavedLook { id: string; name: string; values: SettingsValues }

export const pickLook = (all: SettingsValues): SettingsValues => Object.fromEntries(LOOK_KEYS.filter(k => k in all).map(k => [k, all[k]]));

/** "19:30" -> minutes since midnight. */
export function minutesOf(v: unknown, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : fallback;
}

export function isNight(now: number, dayFrom: number, nightFrom: number): boolean {
  return nightFrom > dayFrom ? now >= nightFrom || now < dayFrom : now >= nightFrom && now < dayFrom;
}

export function parseMap(v: unknown): Record<string, string> {
  try {
    const o = JSON.parse(String(v || '{}'));
    return o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([, x]) => typeof x === 'string')) as Record<string, string> : {};
  } catch {
    return {};
  }
}

/** K3, K4: the theme that should be on by itself; '' means the user's own look. A workspace's theme wins over the schedule. */
export function wantedLook(s: SettingsValues, space: string, now: number): string {
  const bySpace = parseMap(s['theme.spaces'])[space];
  if (bySpace) return bySpace;
  if (s['theme.schedule'] !== true) return '';
  return String(s[isNight(now, minutesOf(s['theme.dayFrom'], 420), minutesOf(s['theme.nightFrom'], 1140)) ? 'theme.night' : 'theme.day'] || '');
}

/** K15: the user's CSS may not load anything from the internet. */
export function safeCss(css: string): string {
  return css.replace(/\\/g, '').replace(/@import[^;]*;?/gi, '').replace(/(url|image-set|image|src)\(\s*(?!["']?data:)[^)]*\)/gi, 'none');
}

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hex(f(0), f(8), f(4));
}

/** K2: interface colours that go with a picture. `px` is RGBA data, best of a small copy. */
export function paletteFrom(px: ArrayLike<number>): { dark: boolean; accent: string; frame: string; tab: string; panel: string; text: string } {
  const bins = new Array<number>(24).fill(0);
  const sats = new Array<number>(24).fill(0);
  let light = 0;
  let n = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    light += 0.299 * r + 0.587 * g + 0.114 * b;
    n++;
    if (d < 0.06) continue;
    const h = (60 * (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
    const bin = Math.floor(h / 15) % 24;
    bins[bin] += d;
    sats[bin]++;
  }
  const best = bins.indexOf(Math.max(...bins));
  const grey = !bins[best];
  const hue = best * 15 + 7.5;
  const strength = grey ? 0 : Math.min(1, (bins[best] / sats[best]) * 1.4);
  const dark = n ? light / n < 0.55 : true;
  const s = strength * 0.45;
  return dark
    ? { dark, accent: grey ? '#94a3b8' : hsl(hue, 0.5 + strength * 0.3, 0.66), frame: hsl(hue, s, 0.12), tab: hsl(hue, s, 0.24), panel: hsl(hue, s, 0.16), text: '#f1f5f9' }
    : { dark, accent: grey ? '#334155' : hsl(hue, 0.5 + strength * 0.3, 0.38), frame: hsl(hue, s, 0.9), tab: hsl(hue, s, 0.98), panel: hsl(hue, s, 0.96), text: '#111827' };
}
