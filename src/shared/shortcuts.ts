// R1: the user's own search shortcuts, e.g. "yt kedi". Written as "yt=https://…?q=%s", separated by spaces.
export function parseShortcuts(spec: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of spec.split(/\s+/)) {
    const m = /^([\p{L}\p{N}_-]{1,20})=(https?:\/\/\S*%s\S*)$/iu.exec(part);
    if (m) out.set(m[1].toLowerCase(), m[2]);
  }
  return out;
}

export function expandShortcut(input: string, spec: string): string | null {
  const m = /^(\S+)\s+(.+)$/.exec(input.trim());
  const template = m && parseShortcuts(spec).get(m[1].toLowerCase());
  return template ? template.split('%s').join(encodeURIComponent(m![2].trim())) : null;
}
