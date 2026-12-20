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
