/** Comma separated text with quoted fields (RFC 4180). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows;
}

export interface CsvLogin { site: string; username: string; password: string; note: string }

/** Reads the password export of Chrome, Edge, Brave, Opera or Firefox by its header row. */
export function csvLogins(text: string): CsvLogin[] {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const col = (...names: string[]) => head.findIndex(h => names.includes(h.trim().toLowerCase()));
  const url = col('url', 'login_uri', 'website');
  const user = col('username', 'login_username');
  const pass = col('password', 'login_password');
  const note = col('note', 'notes');
  if (url < 0 || pass < 0) return [];
  return rows.map(r => ({ site: (r[url] ?? '').trim(), username: r[user] ?? '', password: r[pass] ?? '', note: r[note] ?? '' })).filter(e => e.site && e.password);
}
