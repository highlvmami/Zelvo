import path from 'node:path';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';
import { FullTextIndex, type FullTextDoc, type FullTextHit } from '../shared/fulltext';

const MAX_DOCS = 2500;
const MAX_TEXT = 8000;
const ISOLATED_WORLD = 1999;

/** Stores the visible text of visited pages and searches it locally (C3). */
class FullTextService {
  private store!: JsonStore<{ docs: FullTextDoc[] }>;
  private index: FullTextIndex | null = null;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'pages.json'), () => ({ docs: [] }), 4000, false, true);
  }

  // Up to twenty million characters: only held while pages are being visited or searched.
  private idle: NodeJS.Timeout | undefined;
  private used(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      this.index = null;
      this.store.unload();
    }, 180_000).unref();
  }

  private idx(): FullTextIndex {
    this.used();
    if (!this.index) this.index = FullTextIndex.from(this.store.get().docs);
    return this.index;
  }

  async capture(wc: WebContents): Promise<void> {
    if (!settings.get<boolean>('history.fullText') || !settings.get<boolean>('privacy.saveHistory')) return;
    const url = wc.getURL();
    if (!/^https?:/.test(url)) return;
    try {
      const res = await wc.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [
        { code: `(document.body ? document.body.innerText : '').slice(0, ${MAX_TEXT * 2})` },
      ]);
      if (wc.isDestroyed() || wc.getURL() !== url) return;
      const text = String(res ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
      if (text.length < 40) return;
      this.put({ url, title: wc.getTitle() || url, text, ts: Date.now() });
    } catch {
      /* page navigated away or blocked script execution */
    }
  }

  private put(doc: FullTextDoc): void {
    this.used();
    const key = doc.url.replace(/#.*$/, '');
    this.store.update(d => {
      d.docs = d.docs.filter(x => x.url.replace(/#.*$/, '') !== key);
      d.docs.push(doc);
      if (d.docs.length > MAX_DOCS) d.docs.splice(0, d.docs.length - MAX_DOCS);
    });
    this.index = null;
  }

  search(query: string, limit = 30): FullTextHit[] {
    if (!settings.get<boolean>('history.fullText')) return [];
    return this.idx().search(query, limit);
  }

  count(): number {
    this.used();
    return this.store.get().docs.length;
  }

  removeUrl(url: string): void {
    this.used();
    this.store.update(d => (d.docs = d.docs.filter(x => x.url !== url)));
    this.index = null;
  }

  clear(): void {
    this.store.set({ docs: [] });
    this.index = null;
  }

  flush(): void {
    this.store?.flush();
  }
}

export const fulltext = new FullTextService();
