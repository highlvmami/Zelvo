// J3: Zelvo's own small extension format: a folder with zelvo-extension.json, scripts and styles.
export interface Manifest { name: string; version: string; description: string; matches: string[]; js: string[]; css: string[] }

const FILE = /^[\w][\w.-]*(\/[\w][\w.-]*)*$/;

/** scheme://host/path with * wildcards; "*." also matches the bare domain. */
export function matchPattern(pattern: string, url: string): boolean {
  const m = /^(\*|https?):\/\/([^/]+)(\/.*)$/.exec(pattern);
  if (!m) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const scheme = u.protocol.slice(0, -1);
  if (!/^https?$/.test(scheme) || (m[1] !== '*' && m[1] !== scheme)) return false;
  const host = m[2];
  if (host !== '*') {
    if (host.startsWith('*.')) {
      if (u.hostname !== host.slice(2) && !u.hostname.endsWith(host.slice(1))) return false;
    } else if (u.hostname !== host) return false;
  }
  const re = new RegExp('^' + m[3].split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return re.test(u.pathname + u.search);
}

export function parseManifest(raw: string): Manifest | null {
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 20) : []);
  const files = (v: unknown) => list(v).filter(f => FILE.test(f));
  const matches = list(d?.matches).filter(p => /^(\*|https?):\/\/(\*|(\*\.)?[\w.-]+)\/.*$/.test(p));
  const js = files(d?.js);
  const css = files(d?.css);
  if (typeof d?.name !== 'string' || !d.name.trim() || !matches.length || (!js.length && !css.length)) return null;
  return { name: d.name.trim().slice(0, 60), version: String(d.version ?? '1.0.0').slice(0, 20), description: String(d.description ?? '').slice(0, 300), matches, js, css };
}
