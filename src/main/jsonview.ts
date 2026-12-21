import type { WebContents } from 'electron';
import { settings } from './settings-service';

/**
 * D4: JSON files open as a tree that folds, with a switch back to the raw text.
 * Runs only on pages whose content type is JSON, so no site script is on the page.
 */
const SCRIPT = `(() => {
  if (!/json/i.test(document.contentType) || document.getElementById('zv-json')) return;
  const raw = document.body ? document.body.innerText : '';
  if (raw.length > 8e6) return;
  let data;
  try { data = JSON.parse(raw); } catch { return; }
  const tr = TR;
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
  const node = (v, key, last) => {
    const row = el('div', 'r');
    if (key !== null) row.append(el('span', 'k', JSON.stringify(key)), ': ');
    const comma = last ? '' : ',';
    if (v && typeof v === 'object') {
      const arr = Array.isArray(v);
      const keys = Object.keys(v);
      const t = el('span', 't', arr ? '[' : '{');
      const kids = el('div', 'c');
      keys.forEach((k, i) => kids.append(node(v[k], arr ? null : k, i === keys.length - 1)));
      const sum = el('span', 'n', ' ' + keys.length + (arr ? (tr ? ' öğe ' : ' items ') : (tr ? ' alan ' : ' keys ')));
      sum.hidden = true;
      t.onclick = () => { const h = !kids.hidden; kids.hidden = h; sum.hidden = !h; row.classList.toggle('f', h); };
      row.append(t, sum, kids, el('span', 'p', (arr ? ']' : '}') + comma));
      return row;
    }
    const cls = v === null ? 'z' : typeof v === 'string' ? 's' : typeof v === 'number' ? 'm' : 'b';
    const s = el('span', cls, JSON.stringify(v));
    if (typeof v === 'string' && /^https?:\\/\\//.test(v)) { const a = el('a', 's', JSON.stringify(v)); a.href = v; s.replaceChildren(a); }
    row.append(s, comma);
    return row;
  };
  const css = el('style', '', '#zv-json{font:13px/1.6 Consolas,monospace;padding:8px 16px}#zv-json .c{margin-left:18px;border-left:1px dotted #8885;padding-left:8px}#zv-json .t{cursor:pointer}#zv-json .t:hover{background:#8883}#zv-json .k{color:#9333ea}#zv-json .s,#zv-json .s a{color:#15803d}#zv-json .m{color:#2563eb}#zv-json .b{color:#c2410c}#zv-json .z{color:#6b7280}#zv-json .n{color:#6b7280;font-style:italic}#zv-bar{position:sticky;top:0;display:flex;gap:8px;padding:6px 16px;background:Canvas;border-bottom:1px solid #8884;font:13px system-ui}#zv-bar button{font:inherit;padding:3px 10px;cursor:pointer}@media (prefers-color-scheme:dark){#zv-json .k{color:#c084fc}#zv-json .s,#zv-json .s a{color:#4ade80}#zv-json .m{color:#60a5fa}#zv-json .b{color:#fb923c}}');
  const bar = el('div'); bar.id = 'zv-bar';
  const tree = el('div'); tree.id = 'zv-json'; tree.append(node(data, null, true));
  const pre = el('pre', '', JSON.stringify(data, null, 2)); pre.style.cssText = 'margin:0;padding:8px 16px;font:13px Consolas,monospace;white-space:pre-wrap'; pre.hidden = true;
  const b1 = el('button', '', tr ? 'Ham metin' : 'Raw text');
  b1.onclick = () => { pre.hidden = !pre.hidden; tree.hidden = !pre.hidden; b1.textContent = pre.hidden ? (tr ? 'Ham metin' : 'Raw text') : (tr ? 'Ağaç görünümü' : 'Tree view'); };
  const b2 = el('button', '', tr ? 'Hepsini kapat' : 'Collapse all');
  b2.onclick = () => tree.querySelectorAll(':scope > .r > .c .t').forEach(t => { if (!t.parentElement.classList.contains('f')) t.click(); });
  const b3 = el('button', '', tr ? 'Kopyala' : 'Copy');
  b3.onclick = () => navigator.clipboard.writeText(JSON.stringify(data, null, 2));
  bar.append(b1, b2, b3);
  document.head.append(css);
  document.body.replaceChildren(bar, tree, pre);
})()`;

export function viewJson(wc: WebContents): void {
  if (!settings.get<boolean>('tools.jsonViewer')) return;
  const url = wc.getURL();
  if (!/^(https?|file):/.test(url)) return;
  wc.executeJavaScript(SCRIPT.replace('TR', String(settings.get('general.language') !== 'en'))).catch(() => {});
}
