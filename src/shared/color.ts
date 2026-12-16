// M6: colour conversions for the developer tools page.
export interface Rgb { r: number; g: number; b: number }

export function parseColor(s: string): Rgb | null {
  const t = s.trim().toLowerCase();
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t);
  if (m) {
    const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4), 16) };
  }
  m = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(t);
  if (!m) return null;
  const [r, g, b] = m.slice(1).map(Number);
  return r <= 255 && g <= 255 && b <= 255 ? { r, g, b } : null;
}

export const toHex = ({ r, g, b }: Rgb) => '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');

export function toHsl({ r, g, b }: Rgb): string {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const d = max - Math.min(x, y, z);
  const l = max - d / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return `hsl(${Math.round(h * 60)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}
