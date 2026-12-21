// Network-level ad/tracker blocking (D1) from free Adblock Plus–style filter lists (EasyList, EasyPrivacy).
// Only domain-anchored request rules ("||host^") are used: they cover most ad and tracker servers and
// are cheap to match. Cosmetic (element-hiding) rules and complex options are skipped.

export interface FilterSet {
  block: Set<string>;
  blockThirdParty: Set<string>;
  allow: Set<string>;
}

const SAFE_OPTIONS = new Set(['third-party', '3p', 'script', 'image', 'xmlhttprequest', 'subdocument', 'ping', 'media', 'object', 'other', 'font', 'stylesheet', 'websocket', 'all']);

export function emptyFilters(): FilterSet {
  return { block: new Set(), blockThirdParty: new Set(), allow: new Set() };
}

export function parseFilterList(text: string, into: FilterSet = emptyFilters()): FilterSet {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    // Only these can match below; the test is far cheaper than the ones that follow.
    if (!line.startsWith('||') && !line.startsWith('@@||')) continue;
    if (!line || line[0] === '!' || line[0] === '[' || line.includes('##') || line.includes('#@#') || line.includes('#?#')) continue;
    const exception = line.startsWith('@@');
    const body = exception ? line.slice(2) : line;
    const m = /^\|\|([a-z0-9][a-z0-9.-]*\.[a-z0-9-]{2,})\^(?:\|)?(?:\$(.+))?$/i.exec(body);
    if (!m) continue;
    const host = m[1].toLowerCase();
    const opts = m[2] ? m[2].toLowerCase().split(',') : [];
    if (opts.some(o => !SAFE_OPTIONS.has(o.replace(/^~/, '')) || o.startsWith('~'))) continue;
    if (exception) into.allow.add(host);
    else if (opts.includes('third-party') || opts.includes('3p')) into.blockThirdParty.add(host);
    else into.block.add(host);
  }
  return into;
}

/** Approximate registrable domain (last two labels, or three for common second-level suffixes). */
export function siteOf(host: string): string {
  const parts = host.toLowerCase().split('.');
  if (parts.length <= 2) return parts.join('.');
  const sl = parts[parts.length - 2];
  const twoLevel = ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'gen', 'bel', 'k12', 'av', 'web', 'biz', 'info', 'tv', 'ne', 'or'];
  const n = twoLevel.includes(sl) && parts[parts.length - 1].length === 2 ? 3 : 2;
  return parts.slice(-n).join('.');
}

function* suffixes(host: string): Generator<string> {
  let h = host.toLowerCase();
  while (h.includes('.')) {
    yield h;
    h = h.slice(h.indexOf('.') + 1);
  }
}

export function shouldBlock(f: FilterSet, requestHost: string, pageHost: string): boolean {
  if (!requestHost) return false;
  for (const s of suffixes(requestHost)) if (f.allow.has(s)) return false;
  for (const s of suffixes(requestHost)) {
    if (f.block.has(s)) return true;
    if (f.blockThirdParty.has(s) && (!pageHost || siteOf(pageHost) !== siteOf(requestHost))) return true;
  }
  return false;
}

/** Small built-in list used until the full lists have been downloaded (and when offline). */
export const BUILTIN_FILTERS = `
||doubleclick.net^
||googlesyndication.com^
||googleadservices.com^
||adservice.google.com^
||google-analytics.com^
||adnxs.com^
||taboola.com^
||outbrain.com^
||criteo.com^
||criteo.net^
||scorecardresearch.com^
||quantserve.com^
||hotjar.com^
||moatads.com^
||rubiconproject.com^
||pubmatic.com^
||openx.net^
||amazon-adsystem.com^
||adsrvr.org^
||casalemedia.com^
||advertising.com^
||yieldmo.com^
||smartadserver.com^
||teads.tv^
||connect.facebook.net^$third-party
||analytics.tiktok.com^
||bat.bing.com^
||clarity.ms^
`;
