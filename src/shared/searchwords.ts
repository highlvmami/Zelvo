// B1: the boxes "exactly this", "without these words" and "in the title", written into and read out of a query.
import { isResults } from './search.ts';

export interface SearchWords { exact: string; without: string; title: string }

const TOKEN = /-?(?:\w+:)?"[^"]*"|\S+/g;

function parse(q: string): SearchWords & { rest: string } {
  let exact = '';
  const without: string[] = [];
  const title: string[] = [];
  const rest: string[] = [];
  for (const t of q.match(TOKEN) ?? []) {
    const minus = /^-([^":\s()-][^":\s()]*)$/.exec(t);
    const head = /^intitle:([^":\s()]+)$/i.exec(t);
    if (minus) without.push(minus[1]);
    else if (head) title.push(head[1]);
    else if (!exact && /^"[^"]*[^"\s][^"]*"$/.test(t)) exact = t.slice(1, -1).trim();
    else rest.push(t);
  }
  return { exact, without: without.join(' '), title: title.join(' '), rest: rest.join(' ') };
}

/** What the boxes hold for this results page. */
export function wordsOf(raw: string): SearchWords {
  const { exact, without, title } = parse(isResults(raw) ? new URL(raw).searchParams.get('q') ?? '' : '');
  return { exact, without, title };
}

const list = (s: string) => s.split(/[\s,]+/).map(w => w.replace(/[":()]/g, '').replace(/^-+/, '')).filter(Boolean);

/** The same search with the boxes as given. Null when nothing changes or nothing would be left to search for. */
export function withWords(raw: string, w: SearchWords): string | null {
  if (!isResults(raw)) return null;
  const u = new URL(raw);
  const { rest } = parse(u.searchParams.get('q') ?? '');
  const exact = w.exact.replace(/"/g, ' ').replace(/\s+/g, ' ').trim();
  const wanted = [exact && `"${exact}"`, ...list(w.title).map(x => 'intitle:' + x)].filter(Boolean);
  // Sites, file types and minus words alone are no search.
  if (!wanted.length && !rest.split(' ').some(t => t && !/^[-(]|^(site|filetype):|^OR$|\)$/i.test(t))) return null;
  const q = [rest, ...wanted, ...list(w.without).map(x => '-' + x)].filter(Boolean).join(' ');
  if (q === (u.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim()) return null;
  u.searchParams.set('q', q);
  u.searchParams.delete('start');
  return u.toString();
}

/** B2: the words to look for in a page; "two words" in quotes stay together. At most eight. */
export function splitWords(text: string): string[] {
  const out = new Map<string, string>();
  for (const m of text.matchAll(/"([^"]+)"|[^\s"]+/g)) {
    const w = (m[1] ?? m[0]).trim();
    if (w) out.set(w.toLocaleLowerCase('tr'), w);
  }
  return [...out.values()].slice(0, 8);
}
