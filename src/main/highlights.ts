import path from 'node:path';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';
import { pageKey } from './stickies';
import { addHighlight, type Highlight } from '../shared/highlight';

// D4: highlights painted with the CSS Highlight API, so the page's own elements are never changed.
const WORLD = 1018;
const CSS_RULE = '::highlight(zelvo-hl){background-color:#fde047;color:#111827}';

// The page text as one string, with the text node behind every position.
const INDEX = `const nodes = []; let all = '';
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push([all.length, n]); all += n.data; }`;

const PAINT = (list: Highlight[]) => `(() => {
  ${INDEX}
  const at = pos => { let i = nodes.length - 1; while (i > 0 && nodes[i][0] > pos) i--; return [nodes[i][1], pos - nodes[i][0]]; };
  const ranges = [];
  for (const h of ${JSON.stringify(list)}) {
    let pos = -1;
    for (let i = 0; i <= h.n; i++) { pos = all.indexOf(h.text, pos + 1); if (pos < 0) break; }
    if (pos < 0) continue;
    const r = new Range(); r.setStart(...at(pos)); r.setEnd(...at(pos + h.text.length)); ranges.push(r);
  }
  CSS.highlights.set('zelvo-hl', new Highlight(...ranges));
  return ranges.length;
})()`;

const SELECTED = `(() => {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed || !document.body) return null;
  const r = sel.getRangeAt(0);
  ${INDEX}
  const offset = (node, off) => {
    const found = nodes.find(x => x[1] === node);
    if (found) return found[0] + off;
    const probe = new Range(); probe.setStart(node, off);
    const next = nodes.find(x => probe.comparePoint(x[1], 0) >= 0);
    return next ? next[0] : all.length;
  };
  const start = offset(r.startContainer, r.startOffset), end = offset(r.endContainer, r.endOffset);
  const text = all.slice(start, end);
  let n = 0;
  for (let p = all.indexOf(text); p >= 0 && p < start; p = all.indexOf(text, p + 1)) n++;
  sel.removeAllRanges();
  return text ? { text, n } : null;
})()`;

class Highlights {
  private store!: JsonStore<Record<string, Highlight[]>>;
  private styled = new WeakSet<WebContents>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'highlights.json'), () => ({}), 500);
  }

  has(url: string): boolean {
    return !!this.store.get()[pageKey(url)]?.length;
  }

  private run(wc: WebContents, code: string): Promise<unknown> {
    return wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => null);
  }

  private async paint(wc: WebContents, list: Highlight[]): Promise<number> {
    if (!this.styled.has(wc)) {
      this.styled.add(wc);
      wc.once('did-navigate', () => this.styled.delete(wc));
      await wc.insertCSS(CSS_RULE).catch(() => '');
    }
    return Number(await this.run(wc, PAINT(list))) || 0;
  }

  /** Call on dom-ready. Pages that fill in their text later get a second pass. */
  apply(wc: WebContents): void {
    const list = this.store?.get()[pageKey(wc.getURL())];
    if (!list?.length) return;
    const url = wc.getURL();
    void this.paint(wc, list).then(n => {
      if (n < list.length) setTimeout(() => !wc.isDestroyed() && wc.getURL() === url && void this.paint(wc, list), 2500);
    });
  }

  async addSelection(wc: WebContents): Promise<boolean> {
    const key = pageKey(wc.getURL());
    const h = (await this.run(wc, SELECTED)) as Highlight | null;
    if (!key || !h) return false;
    this.store.update(d => (d[key] = addHighlight(d[key] ?? [], h)));
    await this.paint(wc, this.store.get()[key]);
    return true;
  }

  clear(wc: WebContents): void {
    const key = pageKey(wc.getURL());
    this.store.update(d => delete d[key]);
    void this.run(wc, `CSS.highlights.delete('zelvo-hl')`);
  }

  flush(): void {
    this.store?.flush();
  }
}

export const highlights = new Highlights();
