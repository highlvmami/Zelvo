/** Hosts-file or one-host-per-line lists. Local names are never taken. */
export function parseHostList(text: string): Set<string> {
  const out = new Set<string>();
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l || l.startsWith('#')) continue;
    const parts = l.split(/\s+/);
    const host = (parts.length > 1 ? parts[1] : parts[0]).toLowerCase();
    if (/^[a-z0-9_.-]+\.[a-z0-9-]+$/.test(host) && host !== 'localhost.localdomain' && host !== '127.0.0.1' && host !== '0.0.0.0') out.add(host);
  }
  return out;
}
