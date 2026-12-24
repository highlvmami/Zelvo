import type { WebContents } from 'electron';
import { cellNumber } from '../shared/tables';

const WORLD = 1026;

/**
 * C1: a bar over the table under the pointer (or the biggest one) with a search box, a column to look in and
 * sorting by a click on a heading. The page's own rows are hidden and reordered; closing puts everything back.
 */
export async function tableTool(wc: WebContents, tr: boolean, at?: { x: number; y: number }): Promise<'on' | 'off' | 'none'> {
  const words = tr
    ? { find: 'Tabloda ara', all: 'Tüm sütunlar', close: 'Kapat', rows: 'satır', col: 'Sütun', merged: 'Birleşik hücreler var: sıralama kapalı', hint: 'Sıralamak için başlığa tıkla' }
    : { find: 'Search the table', all: 'All columns', close: 'Close', rows: 'rows', col: 'Column', merged: 'Merged cells: sorting is off', hint: 'Click a heading to sort' };
  const code = `(() => {
    const W = ${JSON.stringify(words)}, num = ${cellNumber.toString()};
    const size = t => t.rows.length * (t.rows[0]?.cells.length || 0);
    const at = ${at ? `document.elementFromPoint(${Number(at.x) || 0}, ${Number(at.y) || 0})` : 'null'};
    if (!window.__zt) window.__zt = new Map();
    const open = window.__zt;
    for (const t of open.keys()) if (!t.isConnected) open.delete(t);
    const t = at?.closest('table') || [...document.querySelectorAll('table')].filter(x => x.offsetHeight).sort((a, b) => size(b) - size(a))[0];
    if (!t) return 'none';
    if (open.has(t)) { open.get(t)(); return 'off'; }
    const head = t.tHead?.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : t.rows[0]?.querySelector('th') && !t.rows[0].querySelector('td') ? t.rows[0] : null;
    const rows = [...t.rows].filter(r => r !== head && !t.tHead?.contains(r) && !t.tFoot?.contains(r));
    if (!rows.length) return 'none';
    const text = c => (c?.innerText ?? '').replace(/\\s+/g, ' ').trim();
    const fold = s => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\\p{M}/gu, '');
    // Kept before anything is hidden: innerText is empty in hidden rows.
    const cells = new Map(rows.map(r => [r, [...r.cells].map(text)]));
    const merged = rows.some(r => [...r.cells].some(c => c.rowSpan > 1));
    const parents = new Map(rows.map(r => [r, r.parentNode]));
    const old = new Map(rows.map(r => [r, [r.style.getPropertyValue('display'), r.style.getPropertyPriority('display')]]));
    const n = Math.max(...rows.map(r => r.cells.length));
    const names = Array.from({ length: n }, (_, i) => text(head?.cells[i]).slice(0, 40) || W.col + ' ' + (i + 1));

    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'closed' });
    host.style.cssText = 'all: initial; display: block; margin: 6px 0;';
    const el = (tag, css, props) => { const e = Object.assign(document.createElement(tag), props); e.style.cssText = css; return e; };
    const box = el('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;width:max-content;max-width:95vw;box-sizing:border-box;font:13px system-ui;padding:8px 10px;border-radius:10px;background:#20232a;color:#e5e7eb;');
    const field = 'font:13px system-ui;padding:5px 8px;border-radius:7px;border:1px solid #4b5563;background:#16181d;color:#e5e7eb;';
    const q = el('input', field + 'width:180px', { placeholder: W.find });
    const col = el('select', field + 'max-width:180px');
    col.append(new Option(W.all, ''), ...names.map((x, i) => new Option(x, i)));
    const info = el('span', 'color:#9ca3af');
    const x = el('button', field + 'cursor:pointer', { textContent: W.close });
    box.append(q, col, info, x);
    root.append(box);
    t.before(host);

    let by = -1, dir = 0;
    const filter = () => {
      const words = fold(q.value).split(/\\s+/).filter(Boolean);
      let shown = 0;
      for (const r of rows) {
        const c = cells.get(r);
        const hay = fold(col.value === '' ? c.join('\\n') : c[col.value] ?? '');
        const ok = words.every(w => hay.includes(w));
        if (ok) { shown++; const o = old.get(r); o[0] ? r.style.setProperty('display', o[0], o[1]) : r.style.removeProperty('display'); }
        else r.style.setProperty('display', 'none', 'important');
      }
      info.textContent = shown + ' / ' + rows.length + ' ' + W.rows + ' · ' + (merged ? W.merged : by >= 0 && dir ? names[by] + (dir > 0 ? ' ▲' : ' ▼') : head ? W.hint : '');
    };
    const place = list => {
      // Each row stays in its own part of the table.
      const parts = new Map();
      for (const r of list) { const p = parents.get(r); if (!parts.has(p)) parts.set(p, []); parts.get(p).push(r); }
      for (const [p, rs] of parts) {
        const mark = document.createComment('');
        rs.reduce((a, b) => a.compareDocumentPosition(b) & 2 ? b : a).before(mark);
        for (const r of rs) p.insertBefore(r, mark);
        mark.remove();
      }
    };
    const sort = i => {
      if (merged) return;
      dir = by === i ? (dir === 1 ? -1 : dir === -1 ? 0 : 1) : 1;
      by = i;
      if (!dir) { place(rows); return filter(); }
      const val = new Map(rows.map(r => { const s = cells.get(r)[i] ?? ''; return [r, { s, n: num(s) }]; }));
      const filled = [...val.values()].filter(v => v.s);
      const numeric = filled.length > 0 && filled.filter(v => !isNaN(v.n)).length >= filled.length * 0.8;
      place([...rows].sort((a, b) => {
        const A = val.get(a), B = val.get(b);
        const ea = numeric ? isNaN(A.n) : !A.s, eb = numeric ? isNaN(B.n) : !B.s;
        // Cells without a value stay last in both directions.
        if (ea || eb) return ea && eb ? 0 : ea ? 1 : -1;
        return dir * (numeric ? A.n - B.n : A.s.localeCompare(B.s, 'tr', { numeric: true }));
      }));
      filter();
    };
    const click = e => {
      const c = e.target.closest('th, td');
      if (!e.isTrusted || !c || c.parentNode !== head) return;
      e.preventDefault(); e.stopPropagation();
      sort(c.cellIndex);
    };
    head?.addEventListener('click', click, true);
    const cursor = head?.style.cursor;
    if (head && !merged) head.style.cursor = 'pointer';
    const stop = () => {
      q.value = '';
      filter();
      if (by >= 0) place(rows);
      head?.removeEventListener('click', click, true);
      if (head) head.style.cursor = cursor;
      host.remove();
      open.delete(t);
    };
    open.set(t, stop);
    q.addEventListener('input', filter);
    col.addEventListener('change', filter);
    x.addEventListener('click', stop);
    // The page's own shortcuts should not see what is typed here.
    for (const k of ['keydown', 'keyup', 'keypress']) root.addEventListener(k, e => { e.stopPropagation(); if (k === 'keydown' && e.key === 'Escape') stop(); });
    filter();
    q.focus({ preventScroll: true });
    host.scrollIntoView({ block: 'nearest' });
    return 'on';
  })()`;
  return (await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true).catch(() => 'none')) as 'on' | 'off' | 'none';
}
