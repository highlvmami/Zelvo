import { bookmarks } from './bookmarks';
import { downloads } from './downloads';
import { fulltext } from './fulltext';
import { history } from './history';
import { notes } from './notes';
import { readingList } from './readinglist';
import { wordsIn } from '../shared/words';

export type OwnKind = 'bookmark' | 'history' | 'page' | 'note' | 'download' | 'reading';
/** `open`: an address, a download's id or a note's address. */
export interface OwnHit { kind: OwnKind; title: string; sub: string; open: string }

const day = (ts: number) => new Date(ts).toLocaleDateString();

/**
 * B1: the user's own data for the command bar. With `only` a single kind is listed at length, newest first
 * even without a query; otherwise a few of the kinds the command bar does not search itself.
 */
export function findOwn(query: string, only: string, sharing: boolean): OwnHit[] {
  const q = query.trim();
  // D3: nothing of the user's own is listed while the screen is shared.
  if (sharing || (!q && !only)) return [];
  const max = only ? 100 : 4;
  const out: OwnHit[] = [];
  const want = (k: OwnKind) => (only ? only === k : ['note', 'download', 'reading'].includes(k));
  const take = <T>(list: T[], fits: (x: T) => boolean, hit: (x: T) => OwnHit) => {
    let n = 0;
    for (const x of list) if (n < max && fits(x)) { out.push(hit(x)); n++; }
  };
  if (want('note')) take(notes.list(), n => wordsIn(q, n.body), n => {
    const lines = n.body.trim().split('\n');
    const line = lines.slice(1).find(l => q && wordsIn(q.split(/\s+/)[0], l)) ?? lines[1] ?? '';
    return { kind: 'note', title: lines[0].slice(0, 200), sub: line.slice(0, 200), open: 'zelvo://notes/#' + n.id };
  });
  if (want('download')) take(downloads.list(), d => wordsIn(q, d.filename, d.url), d => ({ kind: 'download', title: d.filename, sub: day(d.startedAt) + ' · ' + d.url.slice(0, 200), open: d.state === 'completed' ? d.id : '' }));
  if (want('reading')) take(readingList.list(), r => wordsIn(q, r.title, r.url, r.tag), r => ({ kind: 'reading', title: r.title, sub: (r.tag ? '#' + r.tag + ' · ' : '') + r.url, open: r.url }));
  if (want('bookmark')) take(bookmarks.list(), b => wordsIn(q, b.title, b.url, b.folder, ...(b.tags ?? [])), b => ({ kind: 'bookmark', title: b.title, sub: (b.tags?.length ? b.tags.map(t => '#' + t).join(' ') + ' · ' : '') + b.url, open: b.url }));
  if (want('history')) {
    const seen = new Set<string>();
    take(history.list('', 0, 100_000), h => !seen.has(h.url) && wordsIn(q, h.title, h.url) && !!seen.add(h.url), h => ({ kind: 'history', title: h.title, sub: day(h.visitedAt) + ' · ' + h.url, open: h.url }));
  }
  if (want('page') && q.length >= 2) take(fulltext.search(q, 60), () => true, p => ({ kind: 'page', title: p.title, sub: p.snippet, open: p.url }));
  return out;
}
