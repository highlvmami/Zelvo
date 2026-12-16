import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, type WebContents } from 'electron';
import { JsonStore } from './store';
import { addStep, cleanStep, type Macro, type Step } from '../shared/macro';

// J1: record clicks and typing on a site, replay them later. Password, card and one-time-code fields are
// never recorded. Scripts run in an isolated world, so pages can neither read the token nor fake steps.
const WORLD = 1015;
const TOKEN = crypto.randomBytes(12).toString('hex');

const SELECTOR = `const esc = s => CSS.escape(s);
  const selector = el => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.id && !/\\d{3,}/.test(n.id)) { parts.unshift('#' + esc(n.id)); break; }
      let p = n.localName;
      if (n.getAttribute('name')) p += '[name="' + esc(n.getAttribute('name')) + '"]';
      const sib = n.parentElement ? [...n.parentElement.children] : [];
      if (sib.filter(x => x.matches(p)).length > 1) p += ':nth-child(' + (sib.indexOf(n) + 1) + ')';
      parts.unshift(p);
      if (document.querySelectorAll(parts.join(' > ')).length === 1) break;
    }
    return parts.join(' > ');
  };`;

const RECORD = `(() => {
  if (window.__zrec) return; window.__zrec = 1;
  ${SELECTOR}
  const secret = el => el.type === 'password' || el.type === 'file' || /cc-|password|one-time-code/.test(el.autocomplete || '') || /pass|sifre|şifre|cvv|cvc|otp|card|kart/i.test((el.name || '') + ' ' + (el.id || ''));
  const field = el => el && (el.localName === 'textarea' || el.localName === 'select' || (el.localName === 'input' && !/^(button|submit|reset|checkbox|radio|image)$/.test(el.type)));
  const send = s => window.__zrec && console.debug('${TOKEN}:' + JSON.stringify(s));
  addEventListener('click', e => {
    if (!e.isTrusted || !e.detail) return;
    const el = e.target.closest('a, button, input, label, summary, select, [role=button], [onclick]') || e.target;
    if (!field(el) && el !== document.body) send({ type: 'click', selector: selector(el) });
  }, true);
  addEventListener('change', e => { const el = e.target; if (e.isTrusted && field(el) && !secret(el)) send({ type: 'input', selector: selector(el), value: el.value }); }, true);
  addEventListener('keydown', e => {
    const el = e.target;
    if (!e.isTrusted || e.key !== 'Enter' || !field(el) || el.localName !== 'input' || secret(el)) return;
    send({ type: 'input', selector: selector(el), value: el.value });
    send({ type: 'enter', selector: selector(el) });
  }, true);
})();`;

const play = (s: Step) => `(() => {
  const el = document.querySelector(${JSON.stringify(s.selector)});
  if (!el) return false;
  if (el.type === 'password') return false;
  el.scrollIntoView({ block: 'center' });
  const s = ${JSON.stringify({ type: s.type, value: s.value ?? '' })};
  if (s.type === 'click') el.click();
  else if (s.type === 'input') {
    const proto = el.localName === 'textarea' ? HTMLTextAreaElement : el.localName === 'select' ? HTMLSelectElement : HTMLInputElement;
    el.focus();
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, s.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    const go = el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    if (go && el.form) el.form.requestSubmit();
  }
  return true;
})()`;

const hostOf = (url: string) => {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.host : '';
  } catch {
    return '';
  }
};
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

class Recorder extends EventEmitter {
  private store!: JsonStore<{ macros: Macro[] }>;
  private rec: { wc: WebContents; startUrl: string; steps: Step[]; off: () => void } | null = null;
  private playing = false;

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'macros.json'), () => ({ macros: [] }), 600);
  }

  get recording(): boolean {
    return !!this.rec;
  }

  start(wc: WebContents): boolean {
    if (this.rec || this.playing || !hostOf(wc.getURL())) return false;
    const onMessage = (e: unknown, ...rest: unknown[]) => {
      const msg = String((e as { message?: string }).message ?? rest[1] ?? '');
      if (!this.rec || !msg.startsWith(TOKEN + ':')) return;
      try {
        const step = cleanStep(JSON.parse(msg.slice(TOKEN.length + 1)), hostOf(wc.getURL()));
        if (step) this.rec.steps = addStep(this.rec.steps, step);
      } catch {
        /* not ours */
      }
    };
    const inject = () => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: RECORD }]).catch(() => {});
    wc.on('console-message', onMessage);
    wc.on('dom-ready', inject);
    this.rec = {
      wc, startUrl: wc.getURL(), steps: [],
      off: () => {
        if (wc.isDestroyed()) return;
        wc.off('console-message', onMessage);
        wc.off('dom-ready', inject);
        wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: 'window.__zrec = 0' }]).catch(() => {});
      },
    };
    inject();
    this.emit('change');
    return true;
  }

  /** Saves the recording; returns the number of steps. */
  stop(): number {
    const r = this.rec;
    if (!r) return 0;
    this.rec = null;
    r.off();
    if (r.steps.length) {
      const name = `${hostOf(r.startUrl)} (${r.steps.length})`;
      this.store.update(d => d.macros.unshift({ id: crypto.randomUUID(), name, startUrl: r.startUrl, steps: r.steps, createdAt: Date.now() }));
    }
    this.emit('change');
    return r.steps.length;
  }

  list(): Macro[] {
    return this.store.get().macros;
  }

  rename(id: string, name: string): void {
    this.store.update(d => {
      const m = d.macros.find(x => x.id === id);
      if (m && name.trim()) m.name = name.trim().slice(0, 80);
    });
    this.emit('change');
  }

  remove(id: string): void {
    this.store.update(d => {
      d.macros = d.macros.filter(m => m.id !== id);
    });
    this.emit('change');
  }

  /** Replays in the given tab. Returns the number of the step that failed, or 0 when all ran. */
  async run(id: string, wc: WebContents): Promise<number> {
    const m = this.list().find(x => x.id === id);
    if (!m || this.playing || this.rec) return -1;
    this.playing = true;
    try {
      await wc.loadURL(m.startUrl).catch(() => {});
      for (const [i, step] of m.steps.entries()) {
        let ok = false;
        for (let t = 0; t < 40 && !ok; t++) {
          await wait(t ? 250 : 600);
          if (wc.isDestroyed()) return i + 1;
          // Never act on a different site than the one the step was recorded on.
          if (wc.isLoading() || hostOf(wc.getURL()) !== step.host) continue;
          ok = !!(await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: play(step) }], true).catch(() => false));
        }
        if (!ok) return i + 1;
      }
      return 0;
    } finally {
      this.playing = false;
    }
  }

  flush(): void {
    this.store?.flush();
  }
}

export const recorder = new Recorder();
