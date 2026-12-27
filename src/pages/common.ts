import { applyTheme } from '../shared/background';
import { t, type StringKey } from '../shared/i18n';
import type { Lang, SettingsValues } from '../shared/settings';

interface InternalBridge {
  invoke<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
  on(cb: (name: string, payload: unknown) => void): void;
}

export const api = (window as unknown as { zelvo: InternalBridge }).zelvo;

export let settings: SettingsValues = {};
export let lang: Lang = 'tr';

export const L = (k: StringKey, vars?: Record<string, string>) => t(lang, k, vars);

export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;

type Listener = (s: SettingsValues) => void;
const listeners: Listener[] = [];
const eventListeners: ((name: string, payload: unknown) => void)[] = [];

export function onSettings(fn: Listener): void {
  listeners.push(fn);
}

export function onEvent(fn: (name: string, payload: unknown) => void): void {
  eventListeners.push(fn);
}

function apply(s: SettingsValues): void {
  settings = s;
  lang = (s['general.language'] as Lang) || 'tr';
  applyTheme(s);
  // The interface wants "r g b" numbers for these; the pages use them as whole colours.
  if (s['appearance.customColors'] === true) {
    const st = document.documentElement.style;
    st.setProperty('--bg', String(s['appearance.colorFrame'] || '#1E293B'));
    st.setProperty('--panel', String(s['appearance.colorPanel'] || '#0F172A'));
  }
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(el => (el.textContent = L(el.dataset.i18n as StringKey)));
  document.querySelectorAll<HTMLInputElement>('[data-i18n-ph]').forEach(el => (el.placeholder = L(el.dataset.i18nPh as StringKey)));
  for (const fn of listeners) fn(s);
}

// A5: titles and tiles that open something when clicked can be reached with Tab and opened with Enter.
const CLICKABLE = 'div[data-open], div[data-copy], div[data-act], th[data-s], .thumb, .nitem';
function reachable(): void {
  document.querySelectorAll<HTMLElement>(CLICKABLE).forEach(el => {
    if (el.tabIndex >= 0) return;
    el.tabIndex = 0;
    el.setAttribute('role', el.matches('[data-open]') ? 'link' : 'button');
  });
}
document.addEventListener('keydown', e => {
  const el = e.target as HTMLElement;
  if ((e.key !== 'Enter' && e.key !== ' ') || !el.matches?.(CLICKABLE)) return;
  e.preventDefault();
  el.click();
});

export async function boot(): Promise<void> {
  reachable();
  new MutationObserver(reachable).observe(document.documentElement, { childList: true, subtree: true });
  if (!api) {
    document.body.textContent = 'Zelvo internal page: API unavailable.';
    return;
  }
  api.on((name, payload) => {
    if (name === 'settings') apply(payload as SettingsValues);
    for (const fn of eventListeners) fn(name, payload);
  });
  apply(await api.invoke<SettingsValues>('settings.all'));
}

export function formatBytes(n: number): string {
  if (!n || n < 0) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return L('today');
  if (d.toDateString() === y.toDateString()) return L('yesterday');
  return d.toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function timeLabel(ts: number): string {
  return new Date(ts).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US', { hour: '2-digit', minute: '2-digit' });
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
