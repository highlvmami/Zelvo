import { userSessions } from './spaces';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { app, dialog, session, type BrowserWindow, type WebContents } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { history } from './history';
import { fulltext } from './fulltext';
import { searches } from './searches';
import { downloads } from './downloads';
import { clipHistory } from './cliphistory';
import { lock } from './lock';
import { toCsv } from '../shared/tables';
import type { PageMeta } from '../shared/cite';

export interface Card { id: string; q: string; a: string; box: number }
export interface Deck { id: string; name: string; cards: Card[] }

const file = (name: string) => path.join(app.getPath('userData'), name);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const hostOf = (url: string) => {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

/** C3, C4, D1, D2 and E2: small features that keep their own little files. */
class Extras {
  private decks!: JsonStore<{ decks: Deck[] }>;
  private cites!: JsonStore<{ list: (PageMeta & { id: string })[] }>;
  private sites!: JsonStore<{ sites: string[] }>;
  private unlocked = new Set<string>();

  init(): void {
    this.decks = new JsonStore(file('cards.json'), () => ({ decks: [] }), 400);
    this.cites = new JsonStore(file('cites.json'), () => ({ list: [] }), 400);
    this.sites = new JsonStore(file('sitelock.json'), () => ({ sites: [] }), 0);
  }

  // ---- C4 study cards
  cardDecks(): Deck[] {
    return this.decks.get().decks;
  }

  saveDecks(list: unknown): void {
    if (!Array.isArray(list)) return;
    const id = (v: unknown) => text(v, 40) || crypto.randomUUID();
    this.decks.set({
      decks: list.slice(0, 100).map((d: Partial<Deck>) => ({
        id: id(d?.id), name: text(d?.name, 80),
        cards: (Array.isArray(d?.cards) ? d.cards : []).slice(0, 1000).map((c: Partial<Card>) => ({ id: id(c?.id), q: text(c?.q, 1000), a: text(c?.a, 2000), box: Math.min(5, Math.max(1, Number(c?.box) || 1)) })),
      })),
    });
  }

  // ---- C3 references
  citations(): (PageMeta & { id: string })[] {
    return this.cites.get().list;
  }

  removeCitation(id: string): void {
    this.cites.update(d => (d.list = d.list.filter(x => x.id !== id)));
  }

  async cite(wc: WebContents): Promise<boolean> {
    const url = wc.getURL();
    if (!/^https?:/.test(url)) return false;
    const found = await wc.executeJavaScript(`(() => {
      const meta = (...names) => { for (const n of names) { const e = document.querySelector('meta[name="' + n + '"],meta[property="' + n + '"]'); if (e && e.content) return e.content.trim(); } return ''; };
      let authors = [...document.querySelectorAll('meta[name="citation_author"]')].map(e => e.content);
      let date = meta('citation_publication_date', 'article:published_time', 'datePublished', 'date');
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        try {
          const all = [].concat(JSON.parse(s.textContent)).flatMap(x => x['@graph'] || [x]);
          for (const x of all) {
            if (!date && x.datePublished) date = x.datePublished;
            if (!authors.length && x.author) authors = [].concat(x.author).map(a => typeof a === 'string' ? a : a && a.name).filter(Boolean);
          }
        } catch {}
      }
      if (!authors.length) { const a = meta('author', 'article:author'); if (a && !/^https?:/.test(a)) authors = [a]; }
      return { title: meta('citation_title', 'og:title') || document.title, site: meta('og:site_name', 'citation_journal_title'), authors, date };
    })()`).catch(() => null) as { title?: string; site?: string; authors?: unknown[]; date?: string } | null;
    const ref = {
      id: crypto.randomUUID(), url, accessed: Date.now(),
      title: text(found?.title, 300) || wc.getTitle(), site: text(found?.site, 120) || hostOf(url), date: text(found?.date, 40),
      authors: (found?.authors ?? []).slice(0, 20).map(a => text(a, 120)).filter(Boolean),
    };
    this.cites.update(d => {
      d.list = [ref, ...d.list.filter(x => x.url !== url)].slice(0, 500);
    });
    return true;
  }

  // ---- E2 table to CSV
  /** The table under the pointer, or else the biggest one on the page. */
  async saveTable(win: BrowserWindow, wc: WebContents, at?: { x: number; y: number }): Promise<'saved' | 'none' | 'cancel'> {
    const point = at ? `document.elementFromPoint(${Number(at.x) || 0}, ${Number(at.y) || 0})?.closest('table') || ` : '';
    const rows = await wc.executeJavaScript(`(() => {
      const size = t => t.rows.length * (t.rows[0]?.cells.length || 0);
      const t = ${point}[...document.querySelectorAll('table')].sort((a, b) => size(b) - size(a))[0];
      if (!t) return null;
      return [...t.rows].slice(0, 20000).map(r => [...r.cells].flatMap(c => [c.innerText.replace(/\\s+/g, ' ').trim(), ...Array(Math.min(50, Math.max(0, c.colSpan - 1))).fill('')]));
    })()`).catch(() => null) as string[][] | null;
    if (!rows?.length) return 'none';
    const tr = settings.get('general.language') === 'tr';
    const name = (wc.getTitle() || 'tablo').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'tablo';
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name + '.csv'), filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }] });
    if (r.canceled || !r.filePath) return 'cancel';
    // Excel in Turkish expects semicolons; the mark at the start makes it read the letters right.
    fs.writeFileSync(r.filePath, '﻿' + toCsv(rows, tr ? ';' : ','));
    return 'saved';
  }

  // ---- D1 the last hour
  async wipeLastHour(win: BrowserWindow): Promise<boolean> {
    const tr = settings.get('general.language') === 'tr';
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: tr ? ['Vazgeç', 'Sil'] : ['Cancel', 'Delete'], defaultId: 0, cancelId: 0, noLink: true,
      message: tr ? 'Son 1 saatin izleri silinsin mi?' : 'Delete the traces of the last hour?',
      detail: tr ? 'Geçmiş, aramalar, indirme kayıtları (dosyalar kalır), kapatılan sekmeler, pano geçmişi ve önbellek silinir. İlk kez bu saat içinde girdiğin sitelerin çerezleri de silinir; daha önce girdiklerinde oturumun açık kalır.' : 'History, searches, download records (files stay), closed tabs, clipboard history and the cache are deleted. Cookies of sites you visited for the first time in this hour go too; sites you used before stay signed in.',
    });
    if (r.response !== 1) return false;
    const since = Date.now() - 3_600_000;
    const all = history.list('', 0, 1_000_000);
    const before = new Set(all.filter(e => e.visitedAt < since).map(e => hostOf(e.url)));
    const fresh = new Set(all.filter(e => e.visitedAt >= since).map(e => hostOf(e.url)).filter(h => h && !before.has(h)));
    for (const e of all) if (e.visitedAt >= since) fulltext.removeUrl(e.url);
    history.clear(since);
    searches.clearSince(since);
    for (const d of downloads.list()) if (d.startedAt >= since) downloads.remove(d.id);
    clipHistory.clear();
    for (const ses of userSessions()) {
      for (const h of fresh) for (const host of [h, 'www.' + h]) for (const scheme of ['https', 'http']) await ses.clearStorageData({ origin: `${scheme}://${host}` });
      await ses.clearCache();
    }
    return true;
  }

  // ---- D2 sites behind the password
  lockedSites(): string[] {
    return this.sites.get().sites;
  }

  addSite(input: string): boolean {
    const host = hostOf(/^https?:/i.test(input.trim()) ? input.trim() : 'https://' + input.trim()).toLowerCase();
    if (!host.includes('.') || !lock.hasPassword()) return false;
    if (!this.lockedSites().includes(host)) this.sites.set({ sites: [...this.lockedSites(), host].slice(0, 200) });
    this.unlocked.delete(host);
    return true;
  }

  /** Taking a site off the list asks for the password, or anyone at the keyboard could. */
  removeSite(host: string, password: string): { ok: boolean; wait?: number } {
    const r = lock.attempt(password);
    if (r.ok) this.sites.set({ sites: this.lockedSites().filter(s => s !== host) });
    return r;
  }

  private match(url: string): string {
    const host = hostOf(url).toLowerCase();
    return host ? this.lockedSites().find(s => host === s || host.endsWith('.' + s)) ?? '' : '';
  }

  blocks(url: string): boolean {
    const site = this.match(url);
    return !!site && !this.unlocked.has(site) && lock.hasPassword();
  }

  openSite(url: string, password: string): { ok: boolean; wait?: number } {
    const r = lock.attempt(password);
    if (r.ok) this.unlocked.add(this.match(url));
    return r;
  }

  /** Locking Zelvo closes the opened sites again. */
  relock(): void {
    this.unlocked.clear();
  }
}

export const extras = new Extras();
