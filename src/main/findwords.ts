import type { WebContents } from 'electron';
import { splitWords } from '../shared/searchwords';

// B2: several words at once, each in its own colour. Painted with the CSS Highlight API, so the page is not changed.
const WORLD = 1028;
/** Also the colours of the words in the find bar. */
export const WORD_COLORS = ['#fde047', '#86efac', '#7dd3fc', '#f9a8d4', '#fdba74', '#c4b5fd', '#5eead4', '#fca5a5'];
const CSS_RULES = WORD_COLORS.map((c, i) => `::highlight(zelvo-w${i}){background-color:${c};color:#111827}`).join('') + '::highlight(zelvo-w-now){background-color:#c2410c;color:#fff}';
const MAX = 2000;

export interface WordHits { words: { word: string; count: number; color: string }[]; at: number; total: number }

const CLEAR = `for (let i = 0; i < 8; i++) CSS.highlights.delete('zelvo-w' + i); CSS.highlights.delete('zelvo-w-now');`;

const FIND = (words: string[], step: number, only: number) => `(() => {
  const PLAIN = { 'İ': 'i', 'I': 'i', 'ı': 'i', 'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g', 'Ü': 'u', 'ü': 'u', 'Ö': 'o', 'ö': 'o', 'Ç': 'c', 'ç': 'c', 'Â': 'a', 'â': 'a', 'Î': 'i', 'î': 'i', 'Û': 'u', 'û': 'u', '\\u00a0': ' ', '\\n': ' ', '\\t': ' ' };
  // One character for one, so that places in the plain text are places in the page's own.
  const fold = s => s.replace(/[İIıŞşĞğÜüÖöÇçÂâÎîÛû\\u00a0\\n\\t]/g, c => PLAIN[c]).toLowerCase();
  const words = ${JSON.stringify(words)}, only = ${only}, step = ${step};
  ${CLEAR}
  const st = window.__zelvoWords ??= { pos: -1 };
  if (!document.body) return { counts: words.map(() => 0), at: 0, total: 0 };
  const BLOCK = 'address,article,aside,blockquote,button,dd,div,dl,dt,figcaption,footer,form,h1,h2,h3,h4,h5,h6,header,li,main,nav,ol,option,p,pre,section,table,td,th,tr,ul';
  const nodes = [], seen = new Map(); let all = '', last = null;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|TEMPLATE)$/.test(p.nodeName)) continue;
    if (!seen.has(p)) seen.set(p, [p.checkVisibility({ visibilityProperty: true }), p.closest(BLOCK)]);
    const [shown, block] = seen.get(p);
    if (!shown) continue;
    if (last && block !== last) all += '\\u0001'; // a word does not run from one paragraph into the next
    last = block;
    nodes.push([all.length, n]); all += n.data;
  }
  all = fold(all);
  const at = pos => { let a = 0, b = nodes.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (nodes[m][0] <= pos) a = m; else b = m - 1; } return [nodes[a][1], Math.min(pos - nodes[a][0], nodes[a][1].length)]; };
  const hits = [];
  const counts = words.map((w, i) => {
    const f = fold(w), ranges = [];
    for (let p = all.indexOf(f); p >= 0 && ranges.length < ${MAX}; p = all.indexOf(f, p + f.length)) {
      const r = new Range(), e = at(p + f.length - 1);
      r.setStart(...at(p)); r.setEnd(e[0], e[1] + 1);
      ranges.push(r); hits.push({ p, i, r });
    }
    if (ranges.length) CSS.highlights.set('zelvo-w' + i, new Highlight(...ranges));
    return ranges.length;
  });
  const mine = hits.filter(h => only < 0 || h.i === only).sort((a, b) => a.p - b.p);
  if (!mine.length) { st.pos = -1; return { counts, at: 0, total: 0 }; }
  let k = step > 0 ? mine.findIndex(h => h.p > st.pos) : step < 0 ? mine.findLastIndex(h => h.p < st.pos) : mine.findIndex(h => h.r.getBoundingClientRect().bottom > 0);
  if (k < 0) k = step < 0 ? mine.length - 1 : 0;
  const now = mine[k];
  st.pos = now.p;
  const paint = new Highlight(now.r); paint.priority = 1;
  CSS.highlights.set('zelvo-w-now', paint);
  const inView = () => { const b = now.r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; };
  if (!inView()) now.r.startContainer.parentElement.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  if (!inView()) scrollBy({ top: now.r.getBoundingClientRect().top - innerHeight / 2, behavior: 'instant' });
  return { counts, at: k + 1, total: mine.length };
})()`;

const styled = new WeakSet<WebContents>();
let shown: WebContents | null = null;

/** `step`: 1 next, -1 previous, 0 a new search. `only`: the word to step through, or -1 for all. */
export async function findWords(wc: WebContents, text: string, step: number, only: number): Promise<WordHits> {
  if (shown !== wc) clearWords();
  const words = splitWords(text);
  if (!words.length) {
    clearWords();
    return { words: [], at: 0, total: 0 };
  }
  shown = wc;
  if (!styled.has(wc)) {
    styled.add(wc);
    wc.once('did-navigate', () => styled.delete(wc));
    await wc.insertCSS(CSS_RULES).catch(() => '');
  }
  const r = await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: FIND(words, step, only) }]).catch(() => null) as { counts: number[]; at: number; total: number } | null;
  return { words: words.map((word, i) => ({ word, count: r?.counts[i] ?? 0, color: WORD_COLORS[i] })), at: r?.at ?? 0, total: r?.total ?? 0 };
}

export function clearWords(): void {
  const wc = shown;
  shown = null;
  if (wc && !wc.isDestroyed()) wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `${CLEAR} delete window.__zelvoWords;` }]).catch(() => {});
}
