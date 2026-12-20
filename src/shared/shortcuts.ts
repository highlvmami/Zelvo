// R1: the user's own search shortcuts, e.g. "yt kedi". Written as "yt=https://…?q=%s", separated by spaces.
export function parseShortcuts(spec: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of spec.split(/\s+/)) {
    const m = /^([\p{L}\p{N}_-]{1,20})=(https?:\/\/\S*%s\S*)$/iu.exec(part);
    if (m) out.set(m[1].toLowerCase(), m[2]);
  }
  return out;
}

/** C4: ready-made shortcuts; the user's own list wins. */
export const BUILTIN_SHORTCUTS = 'yt=https://www.youtube.com/results?search_query=%s maps=https://www.google.com/maps/search/%s harita=https://www.google.com/maps/search/%s ceviri=https://translate.google.com/?sl=auto&tl=tr&text=%s&op=translate çeviri=https://translate.google.com/?sl=auto&tl=tr&text=%s&op=translate translate=https://translate.google.com/?sl=auto&tl=en&text=%s&op=translate w=https://tr.wikipedia.org/w/index.php?search=%s gh=https://github.com/search?q=%s';

export function expandShortcut(input: string, spec: string): string | null {
  const m = /^(\S+)\s+(.+)$/.exec(input.trim());
  const template = m && parseShortcuts(BUILTIN_SHORTCUTS + ' ' + spec).get(m[1].toLowerCase());
  return template ? template.split('%s').join(encodeURIComponent(m![2].trim())) : null;
}
