// Local full-text index for visited pages (C3). Pure code: an inverted index with BM25 ranking.
// Everything stays on disk on this computer; nothing is sent anywhere.

export interface FullTextDoc {
  url: string;
  title: string;
  text: string;
  ts: number;
}

export interface FullTextHit {
  url: string;
  title: string;
  snippet: string;
  score: number;
  ts: number;
}

const STOP = new Set([
  've', 'ile', 'bir', 'bu', 'şu', 'da', 'de', 'mi', 'mı', 'için', 'ama', 'gibi', 'çok', 'daha', 'olan', 'olarak',
  'the', 'and', 'for', 'with', 'that', 'this', 'are', 'was', 'you', 'from', 'not', 'but', 'have', 'has', 'of', 'to', 'in', 'is', 'on', 'a', 'an', 'or',
]);

/** Lower-cases with Turkish rules, folds a few diacritics and splits into words of 2+ letters. */
export function tokenize(text: string): string[] {
  const lower = text.toLocaleLowerCase('tr');
  const out: string[] = [];
  for (const m of lower.matchAll(/[\p{L}\p{N}]{2,}/gu)) {
    const w = fold(m[0]);
    if (w.length > 40 || STOP.has(w)) continue;
    out.push(w);
  }
  return out;
}

export function fold(w: string): string {
  return w.replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/\p{M}/gu, '');
}

export class FullTextIndex {
  private docs: FullTextDoc[] = [];
  private lengths: number[] = [];
  private postings = new Map<string, Map<number, number>>();
  private totalLen = 0;

  constructor(docs: FullTextDoc[] = []) {
    for (const d of docs) this.add(d);
  }

  get size(): number {
    return this.docs.filter(Boolean).length;
  }

  private add(doc: FullTextDoc): void {
    const id = this.docs.length;
    this.docs.push(doc);
    const toks = tokenize(doc.title + ' ' + doc.title + ' ' + doc.text);
    this.lengths.push(toks.length);
    this.totalLen += toks.length;
    const tf = new Map<string, number>();
    for (const w of toks) tf.set(w, (tf.get(w) ?? 0) + 1);
    for (const [w, n] of tf) {
      let p = this.postings.get(w);
      if (!p) this.postings.set(w, (p = new Map()));
      p.set(id, n);
    }
  }

  /** Rebuilds from the given documents (used after removals). */
  static from(docs: FullTextDoc[]): FullTextIndex {
    return new FullTextIndex(docs);
  }

  search(query: string, limit = 20): FullTextHit[] {
    const terms = [...new Set(tokenize(query))];
    if (!terms.length || !this.docs.length) return [];
    const N = this.docs.length;
    const avg = this.totalLen / N || 1;
    const k1 = 1.2;
    const b = 0.75;
    const scores = new Map<number, number>();
    const matched = new Map<number, number>();
    for (const term of terms) {
      // Prefix match for the last term so results appear while typing.
      const lists: Map<number, number>[] = [];
      const exact = this.postings.get(term);
      if (exact) lists.push(exact);
      if (term === terms[terms.length - 1] && term.length >= 3) {
        for (const [w, p] of this.postings) if (w !== term && w.startsWith(term)) lists.push(p);
      }
      const seen = new Set<number>();
      for (const p of lists) {
        const idf = Math.log(1 + (N - p.size + 0.5) / (p.size + 0.5));
        for (const [id, tf] of p) {
          const len = this.lengths[id];
          const s = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * len) / avg)));
          scores.set(id, (scores.get(id) ?? 0) + s);
          if (!seen.has(id)) {
            seen.add(id);
            matched.set(id, (matched.get(id) ?? 0) + 1);
          }
        }
      }
    }
    const hits: FullTextHit[] = [];
    for (const [id, score] of scores) {
      if ((matched.get(id) ?? 0) < terms.length) continue; // every word must appear
      const d = this.docs[id];
      hits.push({ url: d.url, title: d.title, snippet: snippet(d.text, terms), score, ts: d.ts });
    }
    return hits.sort((a, b2) => b2.score - a.score).slice(0, limit);
  }
}

export function snippet(text: string, terms: string[], radius = 70): string {
  const folded = fold(text.toLocaleLowerCase('tr'));
  let at = -1;
  for (const t of terms) {
    const i = folded.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return text.slice(0, radius * 2).trim();
  const start = Math.max(0, at - radius);
  const end = Math.min(text.length, at + radius);
  return (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim() + (end < text.length ? '…' : '');
}
