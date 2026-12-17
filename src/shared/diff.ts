export type DiffLine = { op: 'same' | 'add' | 'del'; text: string };

/** Line-by-line comparison (longest common subsequence). Inputs are capped to keep it quick. */
export function diffLines(a: string, b: string, max = 3000): DiffLine[] {
  const x = a.split(/\r?\n/).slice(0, max);
  const y = b.split(/\r?\n/).slice(0, max);
  const len = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) len[i][j] = x[i] === y[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      out.push({ op: 'same', text: x[i] });
      i++;
      j++;
    } else if (len[i + 1][j] >= len[i][j + 1]) out.push({ op: 'del', text: x[i++] });
    else out.push({ op: 'add', text: y[j++] });
  }
  while (i < x.length) out.push({ op: 'del', text: x[i++] });
  while (j < y.length) out.push({ op: 'add', text: y[j++] });
  return out;
}
