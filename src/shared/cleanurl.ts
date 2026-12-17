// G3: removes the parameters that only exist to track where a click came from.
const EXACT = new Set(['fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'twclid', 'ttclid', 'yclid', 'igshid', 'igsh', 'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', 'oly_anon_id', 'oly_enc_id', 'vero_id', 's_cid', 'ga_source', 'ref_src']);
const PREFIX = /^(utm_|pk_|mtm_)/i;

/** Returns the address without tracking parameters; unchanged (same string) when there are none. */
export function cleanUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (!/^https?:$/.test(u.protocol) || !u.search) return url;
  // Work on the raw query so the other parameters keep their exact encoding.
  const parts = u.search.slice(1).split('&');
  const kept = parts.filter(p => {
    const name = p.split('=')[0].toLowerCase();
    return !EXACT.has(name) && !PREFIX.test(name);
  });
  if (kept.length === parts.length) return url;
  u.search = kept.join('&');
  return u.href;
}
