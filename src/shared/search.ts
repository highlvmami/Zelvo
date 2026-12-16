// Google search URL builder with filter modes (C1) and site blacklist (C2).
// Only Google's own operators and URL parameters are used; results are never scraped.
import type { SettingsValues } from './settings';

export type SearchMode = 'none' | 'lesson' | 'code' | 'shopping';

export interface SearchFilters {
  mode: SearchMode;
  time: 'any' | 'h' | 'd' | 'w' | 'm' | 'y';
  filetype: string;
  blacklist: string[];
  lessonSites: string[];
  codeSites: string[];
  shortcuts?: string;
}

export function splitList(v: unknown): string[] {
  return String(v ?? '').split(/[,\s]+/).map(s => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(s => /^[a-z0-9.-]+$/i.test(s) && /[a-z]/i.test(s));
}

export function filtersFromSettings(s: SettingsValues): SearchFilters {
  return {
    mode: (s['search.mode'] as SearchMode) || 'none',
    time: (s['search.time'] as SearchFilters['time']) || 'any',
    filetype: String(s['search.filetype'] || 'any'),
    blacklist: s['search.blacklistEnabled'] === false ? [] : splitList(s['search.blacklist']),
    lessonSites: splitList(s['search.lessonSites']),
    codeSites: splitList(s['search.codeSites']),
    shortcuts: String(s['search.shortcuts'] || ''),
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
  if (f?.filetype && f.filetype !== 'any') parts.push(`filetype:${f.filetype}`);
  for (const b of f?.blacklist ?? []) parts.push(`-site:${b}`);
  const params = new URLSearchParams({ q: parts.filter(Boolean).join(' ') });
  if (mode === 'shopping') params.set('tbm', 'shop');
  if (f?.time && f.time !== 'any') params.set('tbs', `qdr:${f.time}`);
  return 'https://www.google.com/search?' + params.toString();
}
