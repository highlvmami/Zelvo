// Google search URL builder with filter modes (C1) and site blacklist (C2).
// Only Google's own operators and URL parameters are used; results are never scraped.
import type { SettingsValues } from './settings';

export type SearchMode = 'none' | 'lesson' | 'work' | 'code' | 'shopping' | 'academic' | `c:${string}`;

export interface SearchFilters {
  mode: SearchMode;
  time: 'any' | 'h' | 'd' | 'w' | 'm' | 'y';
  filetype: string;
  blacklist: string[];
  lessonSites: string[];
  codeSites: string[];
  workSites?: string[];
  /** C2: the user's own modes by name. */
  custom?: Record<string, string[]>;
  shortcuts?: string;
  /** Result language (F1) and country (F2): 'any' or an ISO code. */
  lang?: string;
  country?: string;
  /** Date range (F6) as YYYY-MM-DD; either end may be empty. Takes precedence over `time`. */
  dateFrom?: string;
  dateTo?: string;
}

export const SEARCH_LANGS: [string, string, string][] = [
  ['any', 'Tüm diller', 'Any language'], ['tr', 'Türkçe', 'Turkish'], ['en', 'İngilizce', 'English'], ['de', 'Almanca', 'German'], ['fr', 'Fransızca', 'French'],
  ['es', 'İspanyolca', 'Spanish'], ['it', 'İtalyanca', 'Italian'], ['ru', 'Rusça', 'Russian'], ['ar', 'Arapça', 'Arabic'], ['ja', 'Japonca', 'Japanese'],
];

export const SEARCH_COUNTRIES: [string, string, string][] = [
  ['any', 'Tüm ülkeler', 'Any country'], ['TR', 'Türkiye', 'Turkey'], ['US', 'ABD', 'United States'], ['GB', 'Birleşik Krallık', 'United Kingdom'], ['DE', 'Almanya', 'Germany'],
  ['FR', 'Fransa', 'France'], ['ES', 'İspanya', 'Spain'], ['IT', 'İtalya', 'Italy'], ['AZ', 'Azerbaycan', 'Azerbaijan'], ['JP', 'Japonya', 'Japan'],
];

/** The values offered in the filter menu and the filter bar: value, Turkish, English. */
export const SEARCH_CHOICES: Record<string, [string, string, string][]> = {
  'search.time': [['any', 'Herhangi bir zaman', 'Any time'], ['h', 'Son 1 saat', 'Past hour'], ['d', 'Son 24 saat', 'Past 24 hours'], ['w', 'Son 1 hafta', 'Past week'], ['m', 'Son 1 ay', 'Past month'], ['y', 'Son 1 yıl', 'Past year']],
  'search.filetype': [['any', 'Tüm türler', 'Any type'], ['pdf', 'PDF', 'PDF'], ['docx', 'Word', 'Word'], ['pptx', 'PowerPoint', 'PowerPoint'], ['xlsx', 'Excel', 'Excel'], ['txt', 'Metin', 'Text']],
  'search.lang': SEARCH_LANGS,
  'search.country': SEARCH_COUNTRIES,
};

// F8: named filter sets, stored as JSON in the setting `search.sets`.
export const SET_KEYS = ['search.mode', 'search.time', 'search.filetype', 'search.lang', 'search.country', 'search.dateFrom', 'search.dateTo'] as const;
export interface FilterSetting { name: string; values: Record<string, string> }

export function parseSets(json: unknown): FilterSetting[] {
  try {
    const list = JSON.parse(String(json || '[]'));
    return Array.isArray(list) ? list.filter(x => typeof x?.name === 'string' && x.values && typeof x.values === 'object') : [];
  } catch {
    return [];
  }
}

/** Saves the current filters under a name (same name replaces); at most 12 sets are kept. */
export function saveSet(json: unknown, name: string, current: Record<string, unknown>): string {
  const clean = name.trim().slice(0, 40);
  if (!clean) return String(json || '[]');
  const values = Object.fromEntries(SET_KEYS.map(k => [k, String(current[k] ?? '')]));
  return JSON.stringify([...parseSets(json).filter(x => x.name !== clean), { name: clean, values }].slice(-12));
}

export function removeSet(json: unknown, name: string): string {
  return JSON.stringify(parseSets(json).filter(x => x.name !== name));
}

const isDate = (v?: string): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const usDate = (v: string) => `${Number(v.slice(5, 7))}/${Number(v.slice(8))}/${v.slice(0, 4)}`;

/** A short description of the current filters, used as the default name of a set. */
export function describeFilters(s: Record<string, unknown>, tr: boolean): string {
  const modes: Record<string, [string, string]> = { lesson: ['Okul', 'School'], work: ['İş', 'Work'], code: ['Kod', 'Code'], shopping: ['Alışveriş', 'Shopping'], academic: ['Akademik', 'Academic'] };
  const i = tr ? 1 : 2;
  const parts = [
    modes[String(s['search.mode'])]?.[tr ? 0 : 1] ?? (String(s['search.mode']).startsWith('c:') ? String(s['search.mode']).slice(2) : undefined),
    SEARCH_LANGS.find(x => x[0] === s['search.lang'] && x[0] !== 'any')?.[i],
    SEARCH_COUNTRIES.find(x => x[0] === s['search.country'] && x[0] !== 'any')?.[i],
    s['search.filetype'] && s['search.filetype'] !== 'any' ? String(s['search.filetype']).toUpperCase() : '',
    s['search.dateFrom'] || s['search.dateTo'] ? `${s['search.dateFrom'] || '…'} – ${s['search.dateTo'] || '…'}` : '',
  ];
  return parts.filter(Boolean).join(' · ') || (tr ? 'Filtre seti' : 'Filter set');
}

export function splitList(v: unknown): string[] {
  return String(v ?? '').split(/[,\s]+/).map(s => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(s => /^[a-z0-9.-]+$/i.test(s) && /[a-z]/i.test(s));
}

/** "Okul2: a.com, b.com; Haber: c.com" */
export function parseCustomModes(spec: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const part of String(spec ?? '').split(/[;\n]/)) {
    const m = /^\s*([^:=]{1,24})\s*[:=]\s*(.+)$/.exec(part);
    const sites = m ? splitList(m[2]) : [];
    if (m && sites.length) out[m[1].trim()] = sites;
  }
  return out;
}

export function filtersFromSettings(s: SettingsValues): SearchFilters {
  return {
    mode: (s['search.mode'] as SearchMode) || 'none',
    time: (s['search.time'] as SearchFilters['time']) || 'any',
    filetype: String(s['search.filetype'] || 'any'),
    blacklist: s['search.blacklistEnabled'] === false ? [] : splitList(s['search.blacklist']),
    lessonSites: splitList(s['search.lessonSites']),
    codeSites: splitList(s['search.codeSites']),
    workSites: splitList(s['search.workSites']),
    custom: parseCustomModes(s['search.custom']),
    shortcuts: String(s['search.shortcuts'] || ''),
    lang: String(s['search.lang'] || 'any'),
    country: String(s['search.country'] || 'any'),
    dateFrom: String(s['search.dateFrom'] || ''),
    dateTo: String(s['search.dateTo'] || ''),
  };
}

function siteGroup(sites: string[]): string {
  if (!sites.length) return '';
  return sites.length === 1 ? `site:${sites[0]}` : `(${sites.map(s => `site:${s}`).join(' OR ')})`;
}

const typedOps = (q: string, re: RegExp) => q.split(/\s+/).filter(w => re.test(w)).map(w => w.slice(w.indexOf(':') + 1).toLowerCase());

/** Operators already in the query win over the filters. */
export function buildGoogleUrl(query: string, f?: Partial<SearchFilters>): string {
  const parts = [query.trim()];
  const own = typedOps(parts[0], /^site:./i);
  const mode = own.length && !['shopping', 'academic'].includes(f?.mode ?? '') ? 'none' : f?.mode ?? 'none';
  if (mode === 'lesson' && f?.lessonSites?.length) parts.push(siteGroup(f.lessonSites));
  if (mode === 'code' && f?.codeSites?.length) parts.push(siteGroup(f.codeSites));
  if (mode === 'work' && f?.workSites?.length) parts.push(siteGroup(f.workSites));
  if (mode.startsWith('c:') && f?.custom?.[mode.slice(2)]?.length) parts.push(siteGroup(f.custom[mode.slice(2)]));
  if (f?.filetype && f.filetype !== 'any' && !typedOps(parts[0], /^filetype:./i).length) parts.push(`filetype:${f.filetype}`);
  const without = typedOps(parts[0], /^-site:./i);
  for (const b of f?.blacklist ?? []) if (!own.includes(b) && !without.includes(b)) parts.push(`-site:${b}`);
  const params = new URLSearchParams({ q: parts.filter(Boolean).join(' ') });
  if (f?.lang && f.lang !== 'any') params.set('lr', 'lang_' + f.lang);
  const from = isDate(f?.dateFrom) ? f.dateFrom : '';
  const to = isDate(f?.dateTo) ? f.dateTo : '';
  // F7: Google Scholar only filters by year and has no country filter.
  if (mode === 'academic') {
    if (from) params.set('as_ylo', from.slice(0, 4));
    if (to) params.set('as_yhi', to.slice(0, 4));
    return 'https://scholar.google.com/scholar?' + params.toString();
  }
  if (mode === 'shopping') params.set('tbm', 'shop');
  if (f?.country && f.country !== 'any') params.set('cr', 'country' + f.country);
  if (from || to) params.set('tbs', ['cdr:1', from && 'cd_min:' + usDate(from), to && 'cd_max:' + usDate(to)].filter(Boolean).join(','));
  else if (f?.time && f.time !== 'any') params.set('tbs', `qdr:${f.time}`);
  return 'https://www.google.com/search?' + params.toString();
}

/** Takes the site groups of all modes back out of a query: left in, they would pile up when the mode changes. */
function withoutModes(q: string, f: Partial<SearchFilters>): string {
  const lists = [f.lessonSites, f.workSites, f.codeSites, ...Object.values(f.custom ?? {})];
  // A single "site:x" may be the user's own, so only whole groups are recognised.
  const groups = lists.filter(l => l && l.length > 1).map(l => siteGroup(l!));
  for (const g of groups) q = q.split(g).join(' ');
  return q.replace(/\s+/g, ' ').trim();
}

const PARAM_OF: Record<string, string> = { 'search.lang': 'lr', 'search.country': 'cr', 'search.time': 'tbs', 'search.dateFrom': 'tbs', 'search.dateTo': 'tbs' };

/**
 * The same search again after filters were changed in Zelvo (`changed`: their setting keys), from a Google or
 * Scholar results page. What was picked on Google itself stays. Null when the page is no search or nothing changes.
 */
export function searchAgain(raw: string, f: Partial<SearchFilters>, changed: string[]): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const scholar = u.hostname === 'scholar.google.com' && u.pathname === '/scholar';
  if (!scholar && !(/^(www\.)?google\.[a-z.]+$/.test(u.hostname) && u.pathname === '/search')) return null;
  const has = (k: string) => changed.includes(k);
  let q = withoutModes(u.searchParams.get('q') ?? '', f);
  // A mode of one site looks like the user's own "site:x"; it goes only when the mode itself was changed.
  const single = has('search.mode') ? [f.lessonSites, f.workSites, f.codeSites, ...Object.values(f.custom ?? {})].filter(l => l?.length === 1).map(l => 'site:' + l![0]) : [];
  // What is still switched on is added again below.
  q = q.split(' ').filter(w => !(single.includes(w) || w === 'filetype:' + f.filetype || (has('search.filetype') && /^filetype:\w+$/i.test(w))
    || (/^-site:/.test(w) && (has('search.blacklist') || has('search.blacklistEnabled') || f.blacklist?.includes(w.slice(6)))))).join(' ');
  if (!q) return null;
  const next = new URL(buildGoogleUrl(q, f));
  if (!scholar && next.pathname === '/search') {
    const dropped = new Set(changed.map(k => PARAM_OF[k]));
    for (const k of ['lr', 'cr', 'tbs', 'udm', 'tbm']) {
      const v = u.searchParams.get(k);
      if (!v || next.searchParams.has(k) || dropped.has(k)) continue;
      // Leaving the shopping mode, whose address Google rewrites to udm=28.
      if (has('search.mode') && ((k === 'tbm' && v === 'shop') || (k === 'udm' && v === '28'))) continue;
      if (k === 'udm' && next.searchParams.has('tbm')) continue;
      next.searchParams.set(k, v);
    }
  }
  const same = u.hostname === next.hostname && ['q', 'lr', 'cr', 'tbs', 'udm', 'tbm', 'as_ylo', 'as_yhi'].every(k => (u.searchParams.get(k) ?? '') === (next.searchParams.get(k) ?? ''));
  return same ? null : next.toString();
}

/** The host a result on a Google or Scholar page leads to; '' for anything else. */
export function resultHost(page: string, link: string): string {
  if (!isResults(page)) return '';
  try {
    let u = new URL(link);
    if (/^(www\.)?google\./.test(u.hostname) && u.pathname === '/url') u = new URL(u.searchParams.get('q') || u.searchParams.get('url') || '');
    if (!/^https?:$/.test(u.protocol) || /(^|\.)(google|googleusercontent|gstatic)\.[a-z.]+$/.test(u.hostname)) return '';
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function isResults(raw: string): boolean {
  return /^https:\/\/((www\.)?google\.[a-z.]+\/search|scholar\.google\.com\/scholar)\?(.*&)?q=[^&]/.test(raw);
}

/** The site a results page is narrowed to with a single "site:x", as put there by `onlySite`. */
export function siteOfSearch(raw: string): string {
  const own = isResults(raw) ? typedOps(new URL(raw).searchParams.get('q') ?? '', /^site:[^\s)]+$/i) : [];
  return own.length === 1 && !/\(site:/.test(new URL(raw).searchParams.get('q') ?? '') ? own[0] : '';
}

/** The same search in one site only, or in all sites again when `host` is empty. */
export function onlySite(raw: string, host: string, f: Partial<SearchFilters>): string | null {
  if (!isResults(raw)) return null;
  const u = new URL(raw);
  const q = withoutModes(u.searchParams.get('q') ?? '', f).split(' ').filter(w => !/^site:/i.test(w) && w !== '-site:' + host).join(' ');
  if (!q) return null;
  u.searchParams.set('q', host ? `${q} site:${host}` : q);
  // Scholar knows "site:" too. The page number belongs to the old list.
  u.searchParams.delete('start');
  return u.toString();
}

/** A4: style for the links of the chosen sites on a results page. */
export function favoriteCss(sites: string[], accent: string): string {
  if (!sites.length) return '';
  const sel = sites.flatMap(s => [`[href*="://${s}/"]`, `[href*=".${s}/"]`, `[href*="%2F%2F${s}%2F"]`, `[href*=".${s}%2F"]`]).join(',');
  const color = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5b5fef';
  return `:is(#search, #rso, #botstuff) a:is(${sel}) h3, .gs_rt a:is(${sel}) { background: ${color}33 !important; border-radius: 6px; box-shadow: 0 0 0 4px ${color}33; }
:is(#search, #rso, #botstuff) a:is(${sel}) h3::before, .gs_rt a:is(${sel})::before { content: "★ "; color: ${color}; }`;
}

/**
 * A search typed into Google's own results page: adds the active filters the same way the address bar does.
 * Returns null when nothing is to be added (already filtered, other kind of search, or no filters on).
 */
export function refilterGoogle(raw: string, f: Partial<SearchFilters>): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!/^(www\.)?google\.[a-z.]+$/.test(u.hostname) || u.pathname !== '/search') return null;
  const typed = (u.searchParams.get('q') ?? '').trim();
  const q0 = withoutModes(typed, f);
  const mine = f.mode && f.mode !== 'none' ? siteGroup((f.mode === 'lesson' ? f.lessonSites : f.mode === 'work' ? f.workSites : f.mode === 'code' ? f.codeSites : f.custom?.[f.mode.slice(2)]) ?? []) : '';
  // Groups of another mode are taken out; the current one may stay where it is.
  const stale = q0 !== typed && !(mine && typed.includes(mine) && withoutModes(typed.replace(mine, ' '), f) === typed.replace(mine, ' ').replace(/\s+/g, ' ').trim());
  const q = stale ? q0 : typed;
  if (!q || u.searchParams.has('tbm') || u.searchParams.has('udm')) return null;
  const built = new URL(buildGoogleUrl(q, f));
  if (built.hostname !== u.hostname && built.hostname !== 'www.google.com') return null;
  if (built.pathname !== '/search') return null;
  const bq = built.searchParams.get('q') ?? '';
  const ops = bq.startsWith(q) ? bq.slice(q.length).trim() : '';
  if (ops && q.includes(ops)) return null;
  let changed = false;
  if (stale) {
    u.searchParams.set('q', q);
    changed = true;
  }
  if (ops) {
    u.searchParams.set('q', bq);
    changed = true;
  }
  for (const [k, v] of built.searchParams) {
    if (k === 'q' || u.searchParams.has(k)) continue;
    u.searchParams.set(k, v);
    changed = true;
  }
  return changed ? u.toString() : null;
}
