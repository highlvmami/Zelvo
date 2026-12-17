// D4: a saved highlight is the selected text plus which occurrence of it on the page it was.
export interface Highlight { text: string; n: number }

export function addHighlight(list: Highlight[], h: Highlight): Highlight[] {
  const text = h.text.slice(0, 2000);
  if (!text.trim() || !(h.n >= 0) || list.length >= 200 || list.some(x => x.text === text && x.n === h.n)) return list;
  return [...list, { text, n: Math.floor(h.n) }];
}
