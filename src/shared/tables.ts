/** E2: rows to CSV text. A cell that a spreadsheet would run as a formula is kept as text. */
export function toCsv(rows: string[][], separator: ',' | ';'): string {
  const cell = (v: string) => {
    let s = v;
    if (/^[=@\t\r]/.test(s) || /^[+-](?![\d\s.,%]*$)/.test(s)) s = "'" + s;
    return new RegExp(`["\\n\\r${separator}]`).test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map(r => r.map(cell).join(separator)).join('\r\n') + '\r\n';
}
