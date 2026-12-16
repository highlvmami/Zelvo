// M3: a small RSS 2.0 / Atom reader. Only plain text and links are taken from a feed.
export interface FeedItem { title: string; link: string; date: number; summary: string }
export interface Feed { title: string; items: FeedItem[] }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entities = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });

/** Tag content as plain text: CDATA unwrapped, markup removed. */
function text(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_m, c: string) => c.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  return entities(entities(unwrapped).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

const tag = (block: string, name: string) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block)?.[1] ?? '';

export function parseFeed(xml: string): Feed | null {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) return null;
  const blocks = xml.match(/<(item|entry)(\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];
  const head = xml.split(/<(?:item|entry)[\s>]/i)[0];
  const items = blocks.slice(0, 100).map(b => {
    const atom = /<link\b[^>]*\brel=["']alternate["'][^>]*>/i.exec(b)?.[0] ?? /<link\b(?![^>]*\brel=)[^>]*\bhref=[^>]*>/i.exec(b)?.[0] ?? '';
    const href = /\bhref=["']([^"']+)["']/i.exec(atom)?.[1];
    const link = entities(href ?? text(tag(b, 'link')));
    const date = Date.parse(text(tag(b, 'pubDate') || tag(b, 'updated') || tag(b, 'published') || tag(b, 'dc:date')));
    return {
      title: text(tag(b, 'title')).slice(0, 300),
      link: /^https?:\/\//i.test(link) ? link : '',
      date: Number.isFinite(date) ? date : 0,
      summary: text(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')).slice(0, 300),
    };
  });
  return { title: text(tag(head, 'title')).slice(0, 200), items };
}
