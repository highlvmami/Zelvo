import { net } from 'electron';
import { parseTotp, totpCode } from '../shared/totp';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { app, clipboard, powerMonitor, type WebContents } from 'electron';
import { csvLogins } from '../shared/csv';
import { deriveKey, hostMatches, siteHost, open, passwordIssues, randomPassword, seal, type Entry, type Sealed } from '../shared/vault';

const IDLE_MS = 5 * 60_000;

/** Keeps the decrypted entries in memory only while unlocked; the file on disk is always sealed. */
class Vault extends EventEmitter {
  private key: Buffer | null = null;
  private salt = Buffer.alloc(0);
  private entries: Entry[] = [];
  private timer: NodeJS.Timeout | null = null;
  private blockedUntil = 0;
  /** B3: passwords found in leaks, by entry; kept in memory only. */
  private leaks = new Map<string, number>();

  private file(): string {
    return path.join(app.getPath('userData'), 'vault.json');
  }

  init(): void {
    powerMonitor.on('lock-screen', () => this.lock());
    powerMonitor.on('suspend', () => this.lock());
  }

  state(): { exists: boolean; unlocked: boolean } {
    return { exists: fs.existsSync(this.file()), unlocked: !!this.key };
  }

  private touch(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.lock(), IDLE_MS);
    this.timer.unref();
  }

  private save(): void {
    const tmp = this.file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(seal(this.entries, this.key!, this.salt)));
    fs.renameSync(tmp, this.file());
    this.emit('change');
  }

  create(master: string): boolean {
    if (this.state().exists || master.length < 8) return false;
    this.salt = crypto.randomBytes(16);
    this.key = deriveKey(master, this.salt);
    this.entries = [];
    this.save();
    this.touch();
    return true;
  }

  unlock(master: string): boolean {
    if (Date.now() < this.blockedUntil) return false;
    try {
      const sealed = JSON.parse(fs.readFileSync(this.file(), 'utf8')) as Sealed;
      const salt = Buffer.from(sealed.salt, 'base64');
      const key = deriveKey(master, salt);
      this.entries = open(sealed, key);
      this.key = key;
      this.salt = salt;
    } catch {
      this.blockedUntil = Date.now() + 2000;
      return false;
    }
    this.touch();
    this.emit('change');
    return true;
  }

  lock(): void {
    if (!this.key) return;
    this.key.fill(0);
    this.key = null;
    this.entries = [];
    this.leaks.clear();
    this.emit('change');
  }

  /** The list never carries passwords or two-step keys. */
  list(): (Omit<Entry, 'password' | 'totp'> & { weak: boolean; reused: boolean; hasTotp: boolean; leaked?: number })[] {
    if (!this.key) return [];
    this.touch();
    const issues = passwordIssues(this.entries);
    return this.entries.map(({ password: _p, totp, ...e }) => ({ ...e, ...issues.get(e.id)!, hasTotp: !!totp, leaked: this.leaks.get(e.id) }));
  }

  password(id: string): string {
    if (!this.key) return '';
    this.touch();
    return this.entries.find(e => e.id === id)?.password ?? '';
  }

  /** `totp`: left out or empty keeps the key there is, '-' takes it off. */
  put(e: Partial<Entry>): boolean {
    if (!this.key || !e.site?.trim()) return false;
    const given = e.totp?.trim() ?? '';
    if (given && given !== '-' && !parseTotp(given)) return false;
    const old = this.entries.find(x => x.id === e.id);
    const totp = given === '-' ? '' : given || old?.totp;
    const next: Entry = {
      ...(totp ? { totp } : {}),
      id: old?.id ?? crypto.randomUUID(),
      site: e.site.trim().slice(0, 300),
      username: (e.username ?? '').slice(0, 300),
      password: e.password || old?.password || '',
      note: (e.note ?? '').slice(0, 2000),
    };
    if (old?.password !== next.password) this.leaks.delete(next.id);
    if (old) this.entries[this.entries.indexOf(old)] = next;
    else this.entries.push(next);
    this.save();
    this.touch();
    return true;
  }

  remove(id: string): void {
    if (!this.key) return;
    this.entries = this.entries.filter(e => e.id !== id);
    this.save();
  }

  /** The current two-step code. Refreshing it on screen (`used` false) does not keep the vault open. */
  code(id: string, used: boolean): { code: string; left: number; period: number } | null {
    const t = this.key ? parseTotp(this.entries.find(e => e.id === id)?.totp ?? '') : null;
    if (t && used) this.touch();
    return t && totpCode(t);
  }

  /** Copies the code for the site of the page; the clipboard is cleared like for a password. */
  copyCode(url: string): 'ok' | 'locked' | 'none' {
    if (!this.key) return 'locked';
    const e = this.entries.find(x => x.totp && hostMatches(x.site, siteHost(url)));
    const c = e && this.code(e.id, true);
    if (!c) return 'none';
    this.toClipboard(c.code);
    return 'ok';
  }

  /**
   * B3: asks haveibeenpwned.com whether the passwords are in known leaks. Only the first 5 of the 40 characters
   * of each SHA-1 are sent; the few hundred answers for them are compared here. Runs only when asked for.
   */
  async checkLeaks(): Promise<{ checked: number; leaked: number } | null> {
    if (!this.key) return null;
    this.touch();
    const by = new Map<string, { rest: string; ids: string[] }[]>();
    for (const e of this.entries) {
      if (!e.password) continue;
      const h = crypto.createHash('sha1').update(e.password, 'utf8').digest('hex').toUpperCase();
      const list = by.get(h.slice(0, 5)) ?? [];
      const same = list.find(x => x.rest === h.slice(5));
      if (same) same.ids.push(e.id);
      else list.push({ rest: h.slice(5), ids: [e.id] });
      by.set(h.slice(0, 5), list);
    }
    const found = new Map<string, number>();
    const todo = [...by];
    const work = async () => {
      for (let next = todo.pop(); next; next = todo.pop()) {
        // Padding hides the size of the answer, which could otherwise hint at the five characters.
        const r = await net.fetch('https://api.pwnedpasswords.com/range/' + next[0], { headers: { 'Add-Padding': 'true' }, credentials: 'omit', signal: AbortSignal.timeout(15_000) });
        if (!r.ok) throw new Error('status ' + r.status);
        const counts = new Map((await r.text()).split(/\r?\n/).map(l => l.split(':') as [string, string]));
        for (const { rest, ids } of next[1]) for (const id of ids) found.set(id, Number(counts.get(rest) ?? 0));
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    if (!this.key) return null; // locked meanwhile
    this.leaks = found;
    return { checked: found.size, leaked: [...found.values()].filter(Boolean).length };
  }

  generate(): string {
    return randomPassword();
  }

  /** E1: the saved login for a host, only while unlocked. */
  find(host: string): { u: string; p: string } | null {
    if (!this.key) return null;
    const e = this.entries.find(x => hostMatches(x.site, host));
    if (!e) return null;
    this.touch();
    return { u: e.username, p: e.password };
  }

  /** Adds a login, or updates the password of the same user on the same host. */
  remember(host: string, username: string, password: string): boolean {
    const old = this.entries.find(x => x.username === username && hostMatches(x.site, host));
    return this.put(old ? { ...old, password } : { site: host, username, password });
  }

  has(host: string, username: string, password: string): boolean {
    return this.entries.some(x => x.username === username && x.password === password && hostMatches(x.site, host));
  }

  /** H3: adds logins from another browser's export; ones already there are left as they are. */
  importCsv(text: string): { added: number; skipped: number } | null {
    if (!this.key) return null;
    let added = 0;
    let skipped = 0;
    for (const l of csvLogins(text).slice(0, 5000)) {
      const site = l.site.slice(0, 300);
      if (this.entries.some(x => x.username === l.username && siteHost(x.site) === siteHost(site))) {
        skipped++;
        continue;
      }
      this.entries.push({ id: crypto.randomUUID(), site, username: l.username.slice(0, 300), password: l.password.slice(0, 500), note: l.note.slice(0, 2000) });
      added++;
    }
    if (added) this.save();
    this.touch();
    return { added, skipped };
  }

  /** Copies and clears the clipboard 30 seconds later if it still holds the password. */
  copy(id: string): boolean {
    const p = this.password(id);
    if (!p) return false;
    this.toClipboard(p);
    return true;
  }

  private toClipboard(p: string): void {
    void clipboard.writeText(p);
    setTimeout(async () => {
      if ((await clipboard.readText()) === p) clipboard.clear();
    }, 30_000).unref();
  }

  /** Fills the login form of the page, only when the page's host matches a saved entry. */
  async fill(wc: WebContents): Promise<'ok' | 'locked' | 'none'> {
    if (!this.key) return 'locked';
    let url: URL;
    try {
      url = new URL(wc.getURL());
    } catch {
      return 'none';
    }
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !local) return 'none';
    const e = this.entries.find(x => hostMatches(x.site, url.hostname));
    if (!e) return 'none';
    this.touch();
    const code = `(() => {
      const d = ${JSON.stringify({ u: e.username, p: e.password, origin: url.origin })};
      if (location.origin !== d.origin) return false;
      const visible = el => el.offsetParent !== null && !el.disabled && !el.readOnly;
      const pass = [...document.querySelectorAll('input[type=password]')].find(visible);
      const root = pass?.form || document;
      const user = [...root.querySelectorAll('input[autocomplete=username], input[type=email], input[type=text], input:not([type])')].filter(visible).filter(x => !pass || x.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
      const set = (el, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      if (user && d.u) set(user, d.u);
      if (pass) set(pass, d.p);
      return !!(pass || (user && d.u));
    })()`;
    const ok = await wc.executeJavaScriptInIsolatedWorld(1017, [{ code }]).catch(() => false);
    return ok ? 'ok' : 'none';
  }
}

export const vault = new Vault();
