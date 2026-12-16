import crypto from 'node:crypto';
import path from 'node:path';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';

// J4: hide elements of a site. The picker runs in an isolated world; the page cannot call it.
const WORLD = 1013;
const TOKEN = crypto.randomBytes(12).toString('hex');

function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

/** Only plain selector characters, so a stored value cannot smuggle extra CSS rules. */
export function safeSelector(s: string): boolean {
  return s.length > 0 && s.length <= 500 && !/[{}<;@]|\/\*/.test(s);
}

const PICKER = (tr: boolean) => `(() => {
  if (window.__zpick) return; window.__zpick = 1;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;background:rgba(239,68,68,.25);border:2px solid #ef4444;border-radius:4px';
  const bar = document.createElement('div');
  bar.textContent = ${JSON.stringify(tr ? 'Gizlemek istediğin öğeye tıkla. Vazgeçmek için Esc.' : 'Click the element to hide. Esc to cancel.')};
  bar.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:10px;transform:translateX(-50%);pointer-events:none;background:#111827;color:#fff;font:13px system-ui;padding:8px 14px;border-radius:10px';
  document.documentElement.append(box, bar);
  const esc = s => CSS.escape(s);
  const unique = s => document.querySelectorAll(s).length === 1;
  const selector = el => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.id && !/\\d{3,}/.test(n.id)) { parts.unshift('#' + esc(n.id)); break; }
      let p = n.localName;
      const cls = [...n.classList].filter(c => !/\\d{3,}|active|hover|focus/.test(c)).slice(0, 2);
      p += cls.map(c => '.' + esc(c)).join('');
      const sib = n.parentElement ? [...n.parentElement.children] : [];
      if (sib.filter(x => x.matches(p)).length > 1) p += ':nth-child(' + (sib.indexOf(n) + 1) + ')';
      parts.unshift(p);
      if (unique(parts.join(' > '))) break;
    }
    return parts.join(' > ');
  };
  let cur = null;
  const move = e => { cur = e.target; const r = cur.getBoundingClientRect(); Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px' }); };
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const done = () => {
    removeEventListener('mousemove', move, true); removeEventListener('click', click, true); removeEventListener('keydown', key, true);
    for (const t of ['mousedown', 'mouseup']) removeEventListener(t, stop, true);
    box.remove(); bar.remove(); window.__zpick = 0;
  };
  const click = e => { stop(e); const s = e.target === document.body || e.target === document.documentElement ? '' : selector(e.target); done(); if (s) console.debug('${TOKEN}:' + s); };
  const key = e => { if (e.key === 'Escape') { stop(e); done(); } };
  addEventListener('mousemove', move, true); addEventListener('click', click, true); addEventListener('keydown', key, true);
  for (const t of ['mousedown', 'mouseup']) addEventListener(t, stop, true);
})();`;

class ElementHider {
  private store!: JsonStore<Record<string, string[]>>;
  private css = new WeakMap<WebContents, string>();
  private hooked = new WeakSet<WebContents>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'elements.json'), () => ({}));
  }

  async apply(wc: WebContents): Promise<void> {
    const old = this.css.get(wc);
    if (old) {
      this.css.delete(wc);
      await wc.removeInsertedCSS(old).catch(() => {});
    }
    const list = (this.store?.get()[hostOf(wc.getURL())] ?? []).filter(safeSelector);
    if (!list.length) return;
    // One rule per selector, so a single broken one cannot disable the rest.
    const key = await wc.insertCSS(list.map(s => `${s} { display: none !important; }`).join('\n'), { cssOrigin: 'user' }).catch(() => '');
    if (key) this.css.set(wc, key);
  }

  pick(wc: WebContents, tr: boolean): void {
    if (!hostOf(wc.getURL())) return;
    if (!this.hooked.has(wc)) {
      this.hooked.add(wc);
      wc.on('console-message', (e: unknown, ...rest: unknown[]) => {
        const msg = String((e as { message?: string }).message ?? rest[1] ?? '');
        if (msg.startsWith(TOKEN + ':')) this.add(wc, msg.slice(TOKEN.length + 1));
      });
    }
    wc.focus();
    wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: PICKER(tr) }]).catch(() => {});
  }

  private add(wc: WebContents, selector: string): void {
    const h = hostOf(wc.getURL());
    if (!h || !safeSelector(selector)) return;
    this.store.update(d => {
      d[h] = [...new Set([...(d[h] ?? []), selector])].slice(-200);
    });
    this.apply(wc);
  }

  list(): { host: string; selectors: string[] }[] {
    return Object.entries(this.store.get()).map(([host, selectors]) => ({ host, selectors }));
  }

  remove(host: string, selector?: string): void {
    this.store.update(d => {
      if (selector === undefined) delete d[host];
      else {
        d[host] = (d[host] ?? []).filter(s => s !== selector);
        if (!d[host].length) delete d[host];
      }
    });
  }

  flush(): void {
    this.store?.flush();
  }
}

export const elementHider = new ElementHider();
