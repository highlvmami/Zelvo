import path from 'node:path';
import { app, type WebContents, type WebFrameMain } from 'electron';
import { JsonStore } from './store';

// D1: remembers the page you were on in each PDF and keeps page bookmarks.
// The state lives in Chromium's built-in viewer frame; only the page number is read or set.
interface Entry { page: number; marks: number[]; at: number }

const viewer = (wc: WebContents): WebFrameMain | undefined =>
  wc.mainFrame?.framesInSubtree.find(f => f.url.startsWith('chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/'));
const VIEWPORT = `document.querySelector('pdf-viewer')?.viewport_`;

class Pdf {
  private store!: JsonStore<Record<string, Entry>>;
  private restored = new WeakMap<WebContents, string>();

  /** active() returns the visible, non-private tab. */
  init(active: () => WebContents | undefined): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'pdf.json'), () => ({}), 2000);
    setInterval(() => {
      const wc = active();
      if (wc && !wc.isDestroyed()) void this.tick(wc);
    }, 2000).unref();
  }

  private async run(wc: WebContents, code: string): Promise<unknown> {
    try {
      const r = await viewer(wc)?.executeJavaScript(code);
      return r;
    } catch {
      return undefined;
    }
  }

  /** Current page (from 0), or -1 when the tab is not showing a loaded PDF. */
  async page(wc: WebContents): Promise<number> {
    const n = await this.run(wc, `(v => v?.documentDimensions_ ? v.getMostVisiblePage() : -1)(${VIEWPORT})`);
    return typeof n === 'number' && n >= 0 ? n : -1;
  }

  goTo(wc: WebContents, page: number): void {
    void this.run(wc, `${VIEWPORT}?.goToPage(${Math.max(0, Math.floor(page))})`);
  }

  private async tick(wc: WebContents): Promise<void> {
    const url = wc.getURL();
    const page = await this.page(wc);
    if (page < 0) return;
    const saved = this.store.get()[url];
    if (this.restored.get(wc) !== url) {
      this.restored.set(wc, url);
      if (saved?.page && page === 0) return this.goTo(wc, saved.page);
    }
    if ((saved?.page ?? 0) === page) return;
    this.store.update(d => {
      d[url] = { page, marks: saved?.marks ?? [], at: Date.now() };
      // Keep the most recent 200 documents; bookmarked ones stay.
      for (const [k] of Object.entries(d).filter(([, v]) => !v.marks.length).sort((a, b) => b[1].at - a[1].at).slice(200)) delete d[k];
    });
  }

  marks(url: string): number[] {
    return this.store.get()[url]?.marks ?? [];
  }

  /** Adds the current page to the bookmarks, or removes it. Returns the page number from 1, negative when removed, 0 if not a PDF. */
  async toggleMark(wc: WebContents): Promise<number> {
    const page = await this.page(wc);
    if (page < 0) return 0;
    let added = true;
    this.store.update(d => {
      const e = (d[wc.getURL()] ??= { page, marks: [], at: Date.now() });
      if (e.marks.includes(page)) {
        e.marks = e.marks.filter(m => m !== page);
        added = false;
      } else e.marks = [...e.marks, page].sort((a, b) => a - b);
    });
    return added ? page + 1 : -(page + 1);
  }

  flush(): void {
    this.store?.flush();
  }
}

export const pdf = new Pdf();
