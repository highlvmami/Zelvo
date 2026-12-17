/** The part of a host name a site owns: example.com, or example.com.tr under a two-part ending. */
export function siteOf(host: string): string {
  if (/^[\d.]+$/.test(host) || host.includes(':')) return host;
  const p = host.split('.');
  const two = p.length > 2 && /^(com|co|org|net|gov|edu|ac|k12|gen|web)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2;
  return p.slice(two ? -3 : -2).join('.');
}
