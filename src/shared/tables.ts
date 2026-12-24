/** E2: rows to CSV text. A cell that a spreadsheet would run as a formula is kept as text. */
export function toCsv(rows: string[][], separator: ',' | ';'): string {
  const cell = (v: string) => {
    let s = v;
    if (/^[=@\t\r]/.test(s) || /^[+-](?![\d\s.,%]*$)/.test(s)) s = "'" + s;
    return new RegExp(`["\\n\\r${separator}]`).test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map(r => r.map(cell).join(separator)).join('\r\n') + '\r\n';
}

/**
 * C1: what a table cell counts as when sorting: a number, a date (as yyyymmdd) or NaN for text.
 * Also sent into pages as source text, so it must not use anything outside itself.
 */
export function cellNumber(text: string): number {
  const s = text.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-').trim();
  let m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})\b/.exec(s);
  if (m) return Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]);
  m = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(s);
  if (m) return Number(m[1] + m[2] + m[3]);
  // A few signs around the number are its unit: "₺1.250,50", "%12", "85 km".
  m = /^[^\d-]{0,4}(-?\s?\d[\d.,\s']*)[^\d]{0,8}$/.exec(s);
  if (!m) return NaN;
  let n = m[1].replace(/[\s']/g, '').replace(/[.,]+$/, '');
  const dot = n.lastIndexOf('.');
  const comma = n.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) n = dot > comma ? n.replace(/,/g, '') : n.replace(/\./g, '').replace(',', '.');
  else if (dot >= 0 || comma >= 0) {
    const parts = n.split(dot >= 0 ? '.' : ',');
    // "1.250" and "1.250.000" are grouped thousands; "0.250" and "3.14" are not.
    const grouped = parts.slice(1).every(p => p.length === 3) && !/^-?0/.test(parts[0]) && parts[0].replace('-', '').length <= 3;
    n = grouped || parts.length > 2 ? parts.join('') : parts.join('.');
  }
  return Number(n);
}
