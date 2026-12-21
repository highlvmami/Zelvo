import type { SettingsValues } from './settings';

/** The cards of the new tab page. */
export const CARDS: Record<string, [string, string]> = {
  frequent: ['Sık girilenler', 'Most visited'],
  searches: ['Sık aradıklarım', 'Frequent searches'],
  closed: ['Son kapatılanlar', 'Recently closed'],
  todo: ['Yapılacaklar', 'To-do'],
  downloads: ['Son indirilenler', 'Recent downloads'],
};

/** "frequent|todo" -> the known cards in that order, without repeats. */
export function parseCards(v: unknown): string[] {
  return [...new Set(String(v ?? '').split('|'))].filter(c => Object.hasOwn(CARDS, c));
}

/** Moves one card up (-1) or down (1). */
export function moveCard(list: string[], id: string, by: number): string[] {
  const i = list.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** K5: puts `id` at the place `over` has now. */
export function dropCard(list: string[], id: string, over: string): string[] {
  const to = list.indexOf(over);
  if (id === over || to < 0 || !list.includes(id)) return list;
  const out = list.filter(c => c !== id);
  out.splice(to, 0, id);
  return out;
}

/** Card size: how many columns wide, and its height in pixels (0 fits the content). */
export type Sizes = Record<string, [number, number]>;

export function parseSizes(v: unknown): Sizes {
  const out: Sizes = {};
  let o: unknown = v;
  if (typeof v === 'string') {
    try {
      o = JSON.parse(v || '{}');
    } catch {
      return out;
    }
  }
  if (!o || typeof o !== 'object') return out;
  for (const [k, s] of Object.entries(o)) {
    if (!Object.hasOwn(CARDS, k) || !Array.isArray(s)) continue;
    const w = Math.round(Number(s[0])) || 1;
    const h = Math.round(Number(s[1])) || 0;
    out[k] = [Math.min(3, Math.max(1, w)), h ? Math.min(700, Math.max(110, h)) : 0];
  }
  return out;
}

/** K6: one more new tab page, with its own cards and tiles. The first page lives in the older settings and has the id ''. */
export interface Page { id: string; name: string; cards: string; sizes: Sizes }

export function parsePages(v: unknown): Page[] {
  try {
    const list = JSON.parse(String(v || '[]'));
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    return list.filter(p => p && /^[a-z0-9]{1,12}$/.test(p.id) && !seen.has(p.id) && seen.add(p.id)).slice(0, 8)
      .map(p => ({ id: p.id, name: String(p.name || '?').slice(0, 24), cards: parseCards(p.cards).join('|'), sizes: parseSizes(p.sizes) }));
  } catch {
    return [];
  }
}

export function currentPage(s: SettingsValues): Page {
  return parsePages(s['newtab.pages']).find(p => p.id === s['newtab.page'])
    ?? { id: '', name: '', cards: parseCards(s['newtab.cards']).join('|'), sizes: parseSizes(s['newtab.cardSizes']) };
}

/** The settings to write when the cards or sizes of a page change. */
export function pagePatch(s: SettingsValues, change: { cards?: string[]; sizes?: Sizes }): Record<string, string> {
  const cur = currentPage(s);
  const cards = change.cards?.join('|') ?? cur.cards;
  const sizes = change.sizes ?? cur.sizes;
  if (!cur.id) return { 'newtab.cards': cards, 'newtab.cardSizes': JSON.stringify(sizes) };
  return { 'newtab.pages': JSON.stringify(parsePages(s['newtab.pages']).map(p => (p.id === cur.id ? { ...p, cards, sizes } : p))) };
}
