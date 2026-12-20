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

export function buildGoogleUrl(query: string, f?: Partial<SearchFilters>): string {
  const parts = [query.trim()];
  const mode = f?.mode ?? 'none';
  if (mode === 'lesson' && f?.lessonSites?.length) parts.push(siteGroup(f.lessonSites));
  if (mode === 'code' && f?.codeSites?.length) parts.push(siteGroup(f.codeSites));
  if (mode === 'work' && f?.workSites?.length) parts.push(siteGroup(f.workSites));
  if (mode.startsWith('c:') && f?.custom?.[mode.slice(2)]?.length) parts.push(siteGroup(f.custom[mode.slice(2)]));
  if (f?.filetype && f.filetype !== 'any') parts.push(`filetype:${f.filetype}`);
  for (const b of f?.blacklist ?? []) parts.push(`-site:${b}`);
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
  const q = (u.searchParams.get('q') ?? '').trim();
  if (!q || u.searchParams.has('tbm') || u.searchParams.has('udm')) return null;
  const built = new URL(buildGoogleUrl(q, f));
  if (built.hostname !== u.hostname && built.hostname !== 'www.google.com') return null;
  if (built.pathname !== '/search') return null;
  const bq = built.searchParams.get('q') ?? '';
  const ops = bq.startsWith(q) ? bq.slice(q.length).trim() : '';
  if (ops && q.includes(ops)) return null;
  let changed = false;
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
