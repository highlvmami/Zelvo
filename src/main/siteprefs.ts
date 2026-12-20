import path from 'node:path';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';

// L6: zoom, font and text size remembered per site.
export interface SitePref { zoom?: number; font?: string; size?: number; css?: string; noJs?: boolean; noImages?: boolean; color?: string }

export const FONTS: { id: string; tr: string; en: string; css: string }[] = [
  { id: 'sans', tr: 'Sade (Segoe UI)', en: 'Sans (Segoe UI)', css: '"Segoe UI", system-ui, sans-serif' },
  { id: 'serif', tr: 'Tırnaklı (Georgia)', en: 'Serif (Georgia)', css: 'Georgia, "Times New Roman", serif' },
  { id: 'readable', tr: 'Okunaklı (Verdana)', en: 'Readable (Verdana)', css: 'Verdana, Tahoma, sans-serif' },
  { id: 'mono', tr: 'Eş aralıklı (Consolas)', en: 'Monospace (Consolas)', css: 'Consolas, "Cascadia Mono", monospace' },
];
export const SIZES = [90, 100, 110, 125, 150];

function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

class SitePrefs {
  private store!: JsonStore<Record<string, SitePref>>;
  private css = new WeakMap<WebContents, string>();
  private own = new WeakMap<WebContents, string>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'siteprefs.json'), () => ({}));
  }

  get(url: string): SitePref {
    return this.store?.get()[hostOf(url)] ?? {};
  }

  set(url: string, patch: SitePref): void {
    const h = hostOf(url);
    if (!h) return;
    this.store.update(d => {
      const p = { ...(d[h] ?? {}), ...patch };
      if (p.zoom === 1) delete p.zoom;
      if (!p.font) delete p.font;
      if (!p.size || p.size === 100) delete p.size;
      if (!p.css) delete p.css;
      if (!p.noJs) delete p.noJs;
      if (!p.noImages) delete p.noImages;
      if (!p.color) delete p.color;
      if (Object.keys(p).length) d[h] = p;
      else delete d[h];
    });
  }

  /** O4: the user's own style sheet for a site; an empty one removes it. */
  setCss(host: string, css: string): void {
    const h = host.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
    if (/^[a-z0-9.-]+$/.test(h)) this.set('https://' + h, { css: css.trim().slice(0, 20000) });
  }

  list(): { host: string; pref: SitePref }[] {
    return Object.entries(this.store.get()).map(([host, pref]) => ({ host, pref })).sort((a, b) => a.host.localeCompare(b.host));
  }

  remove(host: string): void {
    this.store.update(d => {
      delete d[host];
    });
  }

  /** Applies the font/size CSS for the page's site (call on dom-ready). */
  async applyText(wc: WebContents): Promise<void> {
    const old = this.css.get(wc);
    if (old) {
      this.css.delete(wc);
      await wc.removeInsertedCSS(old).catch(() => {});
    }
    const p = this.get(wc.getURL());
    const previous = this.own.get(wc);
    if (previous) {
      this.own.delete(wc);
      await wc.removeInsertedCSS(previous).catch(() => {});
    }
    if (p.css) {
      const k = await wc.insertCSS(p.css).catch(() => '');
      if (k) this.own.set(wc, k);
    }
    const font = FONTS.find(f => f.id === p.font);
    if (!font && !p.size) return;
    const rules = [
      font ? `body, body *:not(code):not(pre):not(kbd):not(samp):not([class*="icon"]):not([class*="Icon"]):not(i) { font-family: ${font.css} !important; }` : '',
      p.size ? `html { font-size: ${p.size}% !important; }` : '',
    ].join('\n');
    const key = await wc.insertCSS(rules, { cssOrigin: 'user' }).catch(() => '');
    if (key) this.css.set(wc, key);
  }

  flush(): void {
    this.store?.flush();
  }
}

export const sitePrefs = new SitePrefs();
