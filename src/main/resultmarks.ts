import type { WebContents } from 'electron';
import { filtersFromSettings, isResults, searchedSites, splitList } from '../shared/search';
import { settings } from './settings-service';

const WORLD = 1027;

/**
 * The host of a result link. Google may hide the address behind "/goto?url=…"; the line under the title still
 * shows it, or for a few big sites only their name ("Medium · author").
 */
const HOST = `const NAMES = { medium: 'medium.com', linkedin: 'linkedin.com', youtube: 'youtube.com', reddit: 'reddit.com', facebook: 'facebook.com', instagram: 'instagram.com', x: 'x.com', quora: 'quora.com', tiktok: 'tiktok.com', pinterest: 'pinterest.com', vikipedi: 'wikipedia.org', wikipedia: 'wikipedia.org', dailymotion: 'dailymotion.com', vimeo: 'vimeo.com', udemy: 'udemy.com', github: 'github.com' };
  const hostOf = a => {
    const clean = h => h.toLowerCase().replace(/^www\\./, '');
    try { const u = new URL(a.href); if (/^https?:$/.test(u.protocol) && !/(^|\\.)google\\.[a-z.]+$/.test(u.hostname)) return clean(u.hostname); } catch {}
    const m = /^(?:https?:\\/\\/)?((?:[a-z0-9-]+\\.)+[a-z]{2,})(?![^\\s\\/›])/i.exec((a.querySelector('cite')?.textContent ?? '').trim());
    if (m) return clean(m[1]);
    for (const s of a.querySelectorAll('span')) { const n = /^(\\S+)\\s+·\\s/.exec(s.textContent.trim()); if (n) return NAMES[n[1].toLowerCase()] ?? ''; }
    return '';
  };`;

/**
 * On a Google or Scholar results page: stars the results of the chosen sites (A4) and hides what Google adds from
 * outside the searched sites; with a long list of sites it does not keep to them. A line on top says how many and
 * shows them again. Called again when the chosen sites change.
 */
export function markResults(wc: WebContents): void {
  const url = wc.getURL();
  if (!isResults(url)) return;
  const tr = settings.get('general.language') === 'tr';
  const o = {
    star: splitList(settings.get('search.favorites')), only: searchedSites(url, filtersFromSettings(settings.all())),
    hidden: tr ? 'sonuç, aradığın sitelerin dışından olduğu için gizlendi.' : 'results from outside the searched sites are hidden.', show: tr ? 'Göster' : 'Show', hide: tr ? 'Gizle' : 'Hide',
  };
  const code = `(() => {
  ${HOST}
  const o = ${JSON.stringify(o)};
  const st = window.__zr ??= { off: new Set(), empty: new Set(), open: false };
  st.o = o;
  const within = (h, list) => list.some(s => h === s || h.endsWith('.' + s));
  const plain = s => s.toLocaleLowerCase('tr').replace(/[ışğüöç]/g, c => ({ 'ı': 'i', 'ş': 's', 'ğ': 'g', 'ü': 'u', 'ö': 'o', 'ç': 'c' })[c]).replace(/[^a-z0-9]/g, '');
  const texts = e => { const out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.data.trim(); if (t && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) out.push(t); } return out; };
  // Whether a video or picture in one of Google's boxes is from outside; null when that cannot be told.
  const outside = (item, names) => {
    const far = [item.querySelector('[data-curl]')?.dataset.curl, ...[...item.querySelectorAll('a[href]')].map(a => a.href)];
    for (const h of far) { try { const u = new URL(h); if (/^https?:$/.test(u.protocol) && !/(^|\\.)(google\\.[a-z.]+|gstatic\\.com)$/.test(u.hostname)) return !within(u.hostname.toLowerCase().replace(/^www\\./, ''), st.o.only); } catch {} }
    const t = texts(item), video = t.some(x => /^\\d+:\\d\\d/.test(x));
    // A video names its site after the title, a picture below everything.
    const name = plain((video ? t[1] : t.at(-1)) ?? '');
    if (name.length < 2 || t.length < 2) return null;
    const host = NAMES[name] ?? names.get(name);
    if (host) return !within(host, st.o.only);
    return !st.o.only.some(s => s.split('.').slice(0, -1).some(p => { p = plain(p); return p.length > 3 && (name.includes(p) || p.includes(name)); }));
  };
  st.boxes = () => {
    const names = new Map();
    for (const h of document.querySelectorAll('#rso a h3')) { const a = h.closest('a'), host = hostOf(a), n = plain(a.querySelector('cite')?.closest('div')?.parentElement?.querySelector('span')?.textContent ?? ''); if (host && n) names.set(n, host); }
    for (const box of document.querySelectorAll('#rso > *')) {
      if (box.querySelector('a h3')) continue;
      const items = [...box.querySelectorAll('[data-hveid]')].filter(e => e.querySelector('img,[data-curl]') && e.querySelector('a[href*="/goto?"],a[href^="http"],[data-curl]') && !e.querySelector('[role=heading][aria-level="2"]'));
      const own = items.filter(e => !items.some(x => x !== e && e.contains(x)));
      if (own.length < 2) continue;
      let left = 0;
      for (const item of own) {
        if (outside(item, names) !== true) { left++; continue; }
        let e = item;
        while (e.parentElement !== box && e.parentElement.children.length === 1) e = e.parentElement;
        st.off.add(e);
      }
      // Nothing left in it: its title goes too.
      if (left) st.empty.delete(box); else st.empty.add(box);
    }
  };
  st.run = () => {
    const box = document.querySelector('#rso');
    if (st.o.only.length) st.boxes();
    for (const h of document.querySelectorAll('#rso a h3, #botstuff a h3, .gs_rt a')) {
      const a = h.closest('a'), host = hostOf(a);
      a.toggleAttribute('data-zelvo-star', !!host && within(host, st.o.star));
      if (!st.o.only.length || !host || within(host, st.o.only)) continue;
      // The whole result: the biggest block around the link that holds no other result.
      let e = a;
      while (e.parentElement && !['rso', 'botstuff', 'gs_res_ccl_mid'].includes(e.parentElement.id) && e.parentElement.querySelectorAll('a h3, .gs_rt a').length === 1) e = e.parentElement;
      st.off.add(e);
    }
    for (const e of st.off) if (!e.isConnected) st.off.delete(e);
    for (const e of [...st.off, ...st.empty]) { const v = st.open ? '' : 'none'; if (e.style.display !== v) e.style.setProperty('display', v, v && 'important'); }
    const at = box ?? document.querySelector('#gs_res_ccl_mid');
    if (!at || !st.off.size) return;
    if (!st.note?.isConnected) {
      st.note = document.createElement('div');
      const root = st.note.attachShadow({ mode: 'closed' });
      st.text = document.createElement('span');
      st.btn = document.createElement('button');
      st.btn.style.cssText = 'margin-left:8px;border:0;background:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer';
      st.btn.onclick = () => { st.open = !st.open; st.run(); };
      root.append(st.text, st.btn);
      st.note.style.cssText = 'margin:0 0 16px;font:13px system-ui;opacity:.75';
      at.before(st.note);
    }
    const t = st.off.size + ' ' + st.o.hidden, b = st.open ? st.o.hide : st.o.show;
    if (st.text.textContent !== t) st.text.textContent = t;
    if (st.btn.textContent !== b) st.btn.textContent = b;
  };
  st.run();
  if (!st.seen) {
    let timer = 0;
    st.seen = new MutationObserver(() => { timer ||= setTimeout(() => { timer = 0; st.run(); }, 200); });
    st.seen.observe(document.body, { childList: true, subtree: true });
  }
})()`;
  wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => {});
}

/** The site of the result under the pointer, or ''. */
export async function siteAt(wc: WebContents, x: number, y: number): Promise<string> {
  const code = `(() => { ${HOST} const a = document.elementFromPoint(${Number(x) || 0}, ${Number(y) || 0})?.closest('a'); return a ? hostOf(a) : ''; })()`;
  const host = String(await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => ''));
  return splitList(host)[0] ?? '';
}
