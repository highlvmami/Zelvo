import type { WebContents } from 'electron';
import { filtersFromSettings, isResults, searchedSites, splitList } from '../shared/search';
import { settings } from './settings-service';

const WORLD = 1027;

/**
 * The host of a result link. Google may hide the address behind "/goto?url=…"; the line under the title still
 * shows it, or for a few big sites only their name ("Medium · author").
 */
const HOST = `const NAMES = { medium: 'medium.com', linkedin: 'linkedin.com', youtube: 'youtube.com', reddit: 'reddit.com', facebook: 'facebook.com', instagram: 'instagram.com', x: 'x.com', quora: 'quora.com', tiktok: 'tiktok.com', pinterest: 'pinterest.com' };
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
  const st = window.__zr ??= { off: new Set(), open: false };
  st.o = o;
  const within = (h, list) => list.some(s => h === s || h.endsWith('.' + s));
  st.run = () => {
    const box = document.querySelector('#rso');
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
    for (const e of st.off) { const v = st.open ? '' : 'none'; if (e.style.display !== v) e.style.setProperty('display', v, v && 'important'); }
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
