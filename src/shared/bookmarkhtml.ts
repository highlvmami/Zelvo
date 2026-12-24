// Netscape bookmark file format (used by every browser for bookmark export/import).

export interface BmItem { url: string; title: string; folder: string; tags?: string[] }

/** B4: at most 10 short tags, each once. */
export function cleanTags(tags: unknown[]): string[] {
  const out = new Map<string, string>();
  for (const t of tags) {
    const s = String(t).replace(/^[\s#]+/, '').replace(/[,\s]+/g, ' ').trim().slice(0, 24);
    if (s && !out.has(s.toLocaleLowerCase('tr'))) out.set(s.toLocaleLowerCase('tr'), s);
  }
  return [...out.values()].slice(0, 10);
}

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Firefox writes tags as TAGS="a,b"; Zelvo does the same. */
function tagsOf(a: string): { tags?: string[] } {
  const m = /^<A\s[^>]*\sTAGS="([^"]+)"/i.exec(a);
  return m ? { tags: cleanTags(decode(m[1]).split(',')) } : {};
}

export function parseBookmarkHtml(html: string): BmItem[] {
  const out: BmItem[] = [];
  const stack: string[] = [];
  let pending = '';
  const re = /<H3[^>]*>([\s\S]*?)<\/H3>|<A\s[^>]*HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const tag = m[0].slice(0, 4).toUpperCase();
    if (m[1] !== undefined) pending = decode(m[1].replace(/<[^>]+>/g, '').trim());
    else if (m[2] !== undefined) {
      const url = decode(m[2]);
      if (/^(https?|file):/i.test(url)) out.push({ url, title: decode(m[3].replace(/<[^>]+>/g, '').trim()) || url, folder: stack.filter(Boolean).join('/'), ...tagsOf(m[0]) });
    } else if (tag === '<DL>') {
      stack.push(pending);
      pending = '';
    } else if (tag === '</DL') stack.pop();
  }
  // The outermost list has no folder name; bars exported by browsers are named like "Bookmarks bar".
  return out.map(b => ({ ...b, folder: b.folder.replace(/^(Bookmarks bar|Yer işaretleri çubuğu|Sık kullanılanlar çubuğu|Favorites bar|Bookmarks Toolbar)(\/|$)/i, '') }));
}

export function toBookmarkHtml(items: BmItem[]): string {
  const root: { folders: Map<string, unknown>; items: BmItem[] } = { folders: new Map(), items: [] };
  type Node = typeof root;
  for (const it of items) {
    let node: Node = root;
    for (const part of it.folder.split('/').filter(Boolean)) {
      if (!node.folders.has(part)) node.folders.set(part, { folders: new Map(), items: [] });
      node = node.folders.get(part) as Node;
    }
    node.items.push(it);
  }
  const now = Math.floor(Date.now() / 1000);
  const write = (n: Node, ind: string): string => {
    let s = '';
    for (const [name, child] of n.folders) s += `${ind}<DT><H3 ADD_DATE="${now}">${encode(name)}</H3>\n${ind}<DL><p>\n${write(child as Node, ind + '    ')}${ind}</DL><p>\n`;
    for (const it of n.items) s += `${ind}<DT><A HREF="${encode(it.url)}" ADD_DATE="${now}"${it.tags?.length ? ` TAGS="${encode(it.tags.join(','))}"` : ''}>${encode(it.title)}</A>\n`;
    return s;
  };
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${write(root, '    ')}</DL><p>\n`;
}
