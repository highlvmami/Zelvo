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
    this.emit('change');
  }

  /** The list never carries passwords. */
  list(): (Omit<Entry, 'password'> & { weak: boolean; reused: boolean })[] {
    if (!this.key) return [];
    this.touch();
    const issues = passwordIssues(this.entries);
    return this.entries.map(({ password: _p, ...e }) => ({ ...e, ...issues.get(e.id)! }));
  }

  password(id: string): string {
    if (!this.key) return '';
    this.touch();
    return this.entries.find(e => e.id === id)?.password ?? '';
  }

  put(e: Partial<Entry>): boolean {
    if (!this.key || !e.site?.trim()) return false;
    const old = this.entries.find(x => x.id === e.id);
    const next: Entry = {
      id: old?.id ?? crypto.randomUUID(),
      site: e.site.trim().slice(0, 300),
      username: (e.username ?? '').slice(0, 300),
      password: e.password || old?.password || '',
      note: (e.note ?? '').slice(0, 2000),
    };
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
    void clipboard.writeText(p);
    setTimeout(async () => {
      if ((await clipboard.readText()) === p) clipboard.clear();
    }, 30_000).unref();
    return true;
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
