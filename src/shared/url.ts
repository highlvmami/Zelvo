import { expandShortcut } from './shortcuts.ts';
// Address bar input resolution. Pure functions, no Electron imports (unit tested).

export interface ResolvedInput {
  kind: 'url' | 'search';
  url: string;
}

import { buildGoogleUrl, type SearchFilters } from './search.ts';

export const GOOGLE_SEARCH = 'https://www.google.com/search?q=';
const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'file:', 'zelvo:']);

export function googleSearchUrl(query: string, filters?: Partial<SearchFilters>): string {
  if (filters) return buildGoogleUrl(query, filters);
  return GOOGLE_SEARCH + encodeURIComponent(query.trim());
}

function isLikelyHost(text: string): boolean {
  // example.com, sub.example.co.uk:8080/path?x=1
  const m = /^([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(?::\d{1,5})?(?:[/?#].*)?$/u.exec(text);
  if (!m) return false;
  const tld = m[1].split('.').pop() ?? '';
  return /^(?:[\p{L}]{2,63}|xn--[a-z0-9-]+)$/iu.test(tld);
}

export function resolveInput(raw: string, filters?: Partial<SearchFilters>): ResolvedInput {
  const text = raw.trim();
  if (!text) return { kind: 'url', url: 'zelvo://newtab/' };
  const short = filters?.shortcuts ? expandShortcut(text, filters.shortcuts) : null;
  if (short) return { kind: 'url', url: short };

  // Windows drive path
  if (/^[a-zA-Z]:[\\/]/.test(text)) {
    return { kind: 'url', url: 'file:///' + text.replace(/\\/g, '/') };
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^(?:about|zelvo):/i.test(text)) {
    try {
      const u = new URL(text);
      if (ALLOWED_SCHEMES.has(u.protocol)) return { kind: 'url', url: u.href };
      if (u.protocol === 'about:' && u.href === 'about:blank') return { kind: 'url', url: 'about:blank' };
    } catch {
      /* fall through to search */
    }
    return { kind: 'search', url: googleSearchUrl(text, filters) };
  }

  if (/\s/.test(text)) return { kind: 'search', url: googleSearchUrl(text, filters) };

  if (/^localhost(?::\d{1,5})?(?:[/?#].*)?$/i.test(text) || /^\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?(?:[/?#].*)?$/.test(text)) {
    return { kind: 'url', url: 'http://' + text };
  }

  if (isLikelyHost(text)) {
    try {
      return { kind: 'url', url: new URL('https://' + text).href };
    } catch {
      /* ignore */
    }
  }
  return { kind: 'search', url: googleSearchUrl(text, filters) };
}

/** Display form of a URL for the address bar (hides internal noise). */
export function displayUrl(url: string): string {
  if (url.startsWith('zelvo://newtab')) return '';
  return url;
}

export function isInternal(url: string): boolean {
  return url.startsWith('zelvo://');
}

export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
