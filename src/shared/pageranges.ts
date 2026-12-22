/** "1-3, 5, 8-" as page indexes from 0, in the order written. Empty text is every page; null when it makes no sense. */
export function pageRanges(text: string, count: number): number[] | null {
  if (!text.trim()) return Array.from({ length: count }, (_, i) => i);
  const out: number[] = [];
  for (const part of text.split(/[,;]/).map(x => x.replace(/\s+/g, '')).filter(Boolean)) {
    const m = /^(\d+)?(-)?(\d+)?$/.exec(part);
    if (!m || (!m[1] && !m[3])) return null;
    const from = Number(m[1] ?? 1);
    const to = m[2] ? Number(m[3] ?? count) : from;
    if (from < 1 || to < 1 || from > count || to > count) return null;
    // "5-2" gives the pages backwards.
    for (let i = from; from <= to ? i <= to : i >= to; i += from <= to ? 1 : -1) out.push(i - 1);
  }
  return out.length ? out : null;
}
