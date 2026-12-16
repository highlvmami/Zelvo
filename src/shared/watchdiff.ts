// J2: comparing two snapshots of a page's text.

/** Trimmed, non-empty lines. */
export function toLines(text: string): string[] {
  return text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Lines that appeared and disappeared. Reordering alone does not count as a change. */
export function diffLines(before: string, after: string): { added: string[]; removed: string[] } {
  const count = (lines: string[]) => lines.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map<string, number>());
  const minus = (a: string[], b: Map<string, number>) =>
    a.filter(l => {
      const n = b.get(l) ?? 0;
      if (n) b.set(l, n - 1);
      return !n;
    });
  const a = toLines(before);
  const b = toLines(after);
  return { added: minus(b, count(a)), removed: minus(a, count(b)) };
}
