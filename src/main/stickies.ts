import path from 'node:path';
import crypto from 'node:crypto';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';

// M8: sticky notes pinned to a page. They live in a closed shadow root made from an isolated world,
// so the page cannot read them. M6 ruler shares the world.
export interface Sticky { id: string; x: number; y: number; text: string }

const WORLD = 1016;
const TOKEN = crypto.randomBytes(12).toString('hex');

export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    return /^(https?|file):$/.test(u.protocol) ? u.origin + u.pathname + u.search : '';
  } catch {
    return '';
  }
}

const SCRIPT = (notes: Sticky[], tr: boolean) => `(() => {
  const send = m => console.debug('${TOKEN}:' + JSON.stringify(m));
  if (!window.__zsticky) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = '.n{position:absolute;width:220px;background:#fef08a;color:#1f2937;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25);font:13px system-ui}.h{display:flex;justify-content:flex-end;cursor:move;padding:3px 6px;background:#fde047;border-radius:8px 8px 0 0}.h button{border:0;background:none;cursor:pointer;color:#1f2937}textarea{width:100%;box-sizing:border-box;min-height:90px;border:0;background:transparent;font:inherit;color:inherit;padding:8px;resize:vertical;outline:none}';
    root.append(style);
    document.documentElement.append(host);
    window.__zsticky = n => {
      if (root.querySelector('[data-id="' + n.id + '"]')) return;
      const el = document.createElement('div'); el.className = 'n'; el.dataset.id = n.id; el.style.left = n.x + 'px'; el.style.top = n.y + 'px';
      const head = document.createElement('div'); head.className = 'h';
      const x = document.createElement('button'); x.textContent = '✕'; x.title = ${JSON.stringify(tr ? 'Notu sil' : 'Delete note')};
      const ta = document.createElement('textarea'); ta.value = n.text; ta.placeholder = ${JSON.stringify(tr ? 'Not…' : 'Note…')};
      head.append(x); el.append(head, ta); root.append(el);
      x.onclick = () => { el.remove(); send({ id: n.id, remove: true }); };
      ta.oninput = () => send({ id: n.id, text: ta.value });
      for (const t of ['keydown', 'keyup', 'keypress']) ta.addEventListener(t, e => e.stopPropagation());
      head.onpointerdown = e => {
        if (e.target === x) return;
        const sx = e.pageX - el.offsetLeft, sy = e.pageY - el.offsetTop;
        head.setPointerCapture(e.pointerId);
        head.onpointermove = m => { el.style.left = Math.max(0, m.pageX - sx) + 'px'; el.style.top = Math.max(0, m.pageY - sy) + 'px'; };
        head.onpointerup = () => { head.onpointermove = head.onpointerup = null; send({ id: n.id, x: parseInt(el.style.left), y: parseInt(el.style.top) }); };
      };
    };
  }
  for (const n of ${JSON.stringify(notes)}) window.__zsticky(n);
})();`;

const RULER = (tr: boolean) => `(() => {
  if (window.__zruler) return; window.__zruler = 1;
  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair';
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;border:1px solid #ef4444;background:rgba(239,68,68,.12)';
  const tip = document.createElement('div');
  tip.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);background:#111827;color:#fff;font:13px system-ui;padding:8px 14px;border-radius:10px';
  tip.textContent = ${JSON.stringify(tr ? 'Ölçmek için sürükle. Kapatmak için Esc.' : 'Drag to measure. Esc to close.')};
  layer.append(box, tip); document.documentElement.append(layer);
  let a = null;
  const key = e => { if (e.key === 'Escape') { layer.remove(); window.__zruler = 0; removeEventListener('keydown', key, true); } };
  addEventListener('keydown', key, true);
  layer.onpointerdown = e => { a = { x: e.clientX, y: e.clientY }; layer.setPointerCapture(e.pointerId); };
  layer.onpointermove = e => {
    if (!a) return;
    const w = Math.abs(e.clientX - a.x), h = Math.abs(e.clientY - a.y);
    Object.assign(box.style, { left: Math.min(a.x, e.clientX) + 'px', top: Math.min(a.y, e.clientY) + 'px', width: w + 'px', height: h + 'px' });
    tip.textContent = w + ' × ' + h + ' px · ' + Math.round(Math.hypot(w, h)) + ' px';
  };
  layer.onpointerup = () => (a = null);
})();`;

class Stickies {
  private store!: JsonStore<Record<string, Sticky[]>>;
  private hooked = new WeakSet<WebContents>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'stickies.json'), () => ({}), 600);
  }

  private hook(wc: WebContents): void {
    if (this.hooked.has(wc)) return;
    this.hooked.add(wc);
    wc.on('console-message', (e: unknown, ...rest: unknown[]) => {
      const msg = String((e as { message?: string }).message ?? rest[1] ?? '');
      if (!msg.startsWith(TOKEN + ':')) return;
      try {
        this.update(pageKey(wc.getURL()), JSON.parse(msg.slice(TOKEN.length + 1)));
      } catch {
        /* not ours */
      }
    });
  }

  private update(key: string, m: { id?: string; text?: string; x?: number; y?: number; remove?: boolean }): void {
    if (!key) return;
    this.store.update(d => {
      const list = d[key] ?? [];
      const n = list.find(x => x.id === m.id);
      if (!n) return;
      if (m.remove) list.splice(list.indexOf(n), 1);
      if (typeof m.text === 'string') n.text = m.text.slice(0, 5000);
      if (typeof m.x === 'number') n.x = Math.max(0, Math.round(m.x));
      if (typeof m.y === 'number') n.y = Math.max(0, Math.round(m.y));
      if (list.length) d[key] = list;
      else delete d[key];
    });
  }

  private run(wc: WebContents, code: string): void {
    wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => {});
  }

  /** Call on dom-ready. */
  apply(wc: WebContents, tr: boolean): void {
    const notes = this.store?.get()[pageKey(wc.getURL())];
    if (!notes?.length) return;
    this.hook(wc);
    this.run(wc, SCRIPT(notes, tr));
  }

  add(wc: WebContents, tr: boolean): boolean {
    const key = pageKey(wc.getURL());
    if (!key) return false;
    this.store.update(d => {
      const list = (d[key] ??= []);
      if (list.length < 30) list.push({ id: crypto.randomUUID(), x: 40 + list.length * 24, y: 80 + list.length * 24, text: '' });
    });
    this.apply(wc, tr);
    return true;
  }

  ruler(wc: WebContents, tr: boolean): void {
    wc.focus();
    this.run(wc, RULER(tr));
  }

  flush(): void {
    this.store?.flush();
  }
}

export const stickies = new Stickies();
