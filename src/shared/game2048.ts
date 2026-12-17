/** Slides one row of the 2048 board to the left; returns the new row and the points made. */
export function slide(row: number[]): { row: number[]; gained: number } {
  const v = row.filter(Boolean);
  let gained = 0;
  for (let i = 0; i < v.length - 1; i++) {
    if (v[i] !== v[i + 1]) continue;
    v[i] *= 2;
    gained += v[i];
    v.splice(i + 1, 1);
  }
  while (v.length < row.length) v.push(0);
  return { row: v, gained };
}
