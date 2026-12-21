import path from 'node:path';
import crypto from 'node:crypto';
import { app, powerMonitor } from 'electron';
import { getDataKey, JsonStore, rewriteAll, setDataKey } from './store';
import { unwrapKey, wrapKey, type WrappedKey } from '../shared/sealed';
import { settings } from './settings-service';

interface LockData {
  salt: string;
  hash: string;
  /** For a forgotten password: the hash of the code shown once when the password was set. */
  codeSalt?: string;
  codeHash?: string;
  /** B1: the key of the sealed data files, wrapped by the password and by the recovery code. */
  keys?: { password: WrappedKey; code: WrappedKey };
}

const MIN_SEALED = 8;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** 16 letters and digits without the look-alikes (0/O, 1/I/L), in groups of four. */
const newCode = () => Array.from({ length: 16 }, () => ABC[crypto.randomInt(ABC.length)]).join('').replace(/(.{4})(?!$)/g, '$1-');

const KEYLEN = 64;
// The code is accepted with or without dashes and in either case.
const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/**
 * Password lock screen (D5). The password is never stored: only a salted scrypt hash.
 * While locked every page is detached from the window and muted.
 */
class LockService {
  private store!: JsonStore<Partial<LockData>>;
  private failures = 0;
  private blockedUntil = 0;
  locked = false;
  private passed = false;
  private dropAfterStart = false;
  private windows = new Set<{ setLocked: (on: boolean) => void; send: (on: boolean) => void }>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'lock.json'), () => ({}), 0, true);
    setInterval(() => this.checkIdle(), 30_000).unref();
    powerMonitor.on('lock-screen', () => {
      if (this.active()) this.lockNow();
    });
  }

  /** One entry per window; returns the function that removes it. The first window starts locked. */
  attach(hooks: { setLocked: (on: boolean) => void; send: (on: boolean) => void }): () => void {
    const first = !this.windows.size;
    this.windows.add(hooks);
    // With sealed data the password was given before the window was made.
    if (first && this.active() && !this.passed) this.lockNow();
    else if (this.locked) hooks.setLocked(true);
    return () => void this.windows.delete(hooks);
  }

  hasPassword(): boolean {
    const d = this.store.get();
    return !!(d.salt && d.hash);
  }

  /** The lock is in effect only when it is switched on and a password exists. */
  active(): boolean {
    return settings.get<boolean>('privacy.lockEnabled') && this.hasPassword();
  }

  private derive(password: string, salt: string): Buffer {
    return crypto.scryptSync(password.normalize('NFC'), Buffer.from(salt, 'base64'), KEYLEN, SCRYPT);
  }

  /** For other features that want the same password (no attempt limit; the caller asks once per action). */
  check(password: string): boolean {
    return this.verify(password);
  }

  private verify(password: string): boolean {
    const d = this.store.get();
    if (!d.salt || !d.hash) return false;
    const a = this.derive(password, d.salt);
    const b = Buffer.from(d.hash, 'base64');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  setPassword(current: string, next: string): { ok: boolean; error?: string; code?: string } {
    if (this.hasPassword() && !this.verify(current)) return { ok: false, error: 'wrong' };
    if (!next) {
      if (!this.unseal()) return { ok: false, error: 'write' };
      this.store.set({});
      this.store.flush();
      settings.set('privacy.lockEnabled', false);
      return { ok: true };
    }
    const key = this.encrypted() ? getDataKey() : null;
    if (next.length < (key ? MIN_SEALED : 4)) return { ok: false, error: key ? 'short8' : 'short' };
    const salt = crypto.randomBytes(16).toString('base64');
    const code = newCode();
    const codeSalt = crypto.randomBytes(16).toString('base64');
    this.store.set({ salt, hash: this.derive(next, salt).toString('base64'), codeSalt, codeHash: this.derive(plain(code), codeSalt).toString('base64'), ...(key ? { keys: { password: wrapKey(key, next), code: wrapKey(key, plain(code)) } } : {}) });
    this.store.flush();
    return { ok: true, code };
  }

  // ---- B1: sealed data files
  encrypted(): boolean {
    return !!this.store.get().keys;
  }

  /** Seals every data file. A new recovery code is made, since the old one cannot open the key. */
  encrypt(password: string): { ok: boolean; wait?: number; error?: string; code?: string } {
    if (this.encrypted()) return { ok: true };
    const r = this.attempt(password);
    if (!r.ok) return r;
    if (password.length < MIN_SEALED) return { ok: false, error: 'short8' };
    const key = crypto.randomBytes(32);
    const code = newCode();
    const codeSalt = crypto.randomBytes(16).toString('base64');
    const before = this.store.get();
    // The wrapped key goes to disk first: from here on every file, sealed or still plain, can be read again.
    this.store.set({ ...before, codeSalt, codeHash: this.derive(plain(code), codeSalt).toString('base64'), keys: { password: wrapKey(key, password), code: wrapKey(key, plain(code)) } });
    this.store.flush();
    setDataKey(key);
    this.passed = true;
    try {
      rewriteAll();
      settings.writeBoot();
    } catch {
      if (this.unseal()) this.store.set(before);
      return { ok: false, error: 'write' };
    }
    return { ok: true, code };
  }

  decrypt(password: string): { ok: boolean; wait?: number; error?: string } {
    const r = this.attempt(password);
    if (!r.ok) return r;
    return this.unseal() ? { ok: true } : { ok: false, error: 'write' };
  }

  /** Writes the files plain again; the wrapped key is dropped only when all of them are. */
  private unseal(): boolean {
    const key = getDataKey();
    if (!this.encrypted()) return true;
    if (!key) return false;
    setDataKey(null);
    try {
      rewriteAll();
    } catch {
      setDataKey(key);
      return false;
    }
    const { keys: _keys, ...rest } = this.store.get();
    this.store.set(rest);
    this.store.flush();
    settings.writeBoot();
    return true;
  }

  /** At start, before any data is read. */
  openData(password: string): { ok: boolean; wait?: number } {
    return this.takeKey(this.store.get().keys?.password, password);
  }

  recoverData(code: string): { ok: boolean; wait?: number } {
    const r = this.takeKey(this.store.get().keys?.code, plain(code));
    if (r.ok) this.dropAfterStart = true;
    return r;
  }

  private takeKey(wrapped: WrappedKey | undefined, secret: string): { ok: boolean; wait?: number } {
    const now = Date.now();
    if (now < this.blockedUntil) return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
    const key = wrapped ? unwrapKey(wrapped, secret) : null;
    if (!key) return this.failed(now);
    this.failures = 0;
    this.passed = true;
    setDataKey(key);
    settings.reload();
    return { ok: true };
  }

  /** Once every service has read its file: the recovery code takes the password and the sealing off. */
  started(): void {
    if (!this.dropAfterStart || !this.unseal()) return;
    this.dropAfterStart = false;
    this.store.set({});
    this.store.flush();
    settings.set('privacy.lockEnabled', false);
  }

  hasCode(): boolean {
    return !!this.store.get().codeHash;
  }

  /** A forgotten password: the recovery code removes it. Nothing else is erased. */
  recover(code: string): { ok: boolean; wait?: number } {
    const now = Date.now();
    if (now < this.blockedUntil) return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
    const d = this.store.get();
    const b = Buffer.from(d.codeHash ?? '', 'base64');
    const a = d.codeSalt ? this.derive(plain(code), d.codeSalt) : null;
    if (!a || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return this.failed(now);
    if (!this.unseal()) return { ok: false };
    this.store.set({});
    this.store.flush();
    settings.set('privacy.lockEnabled', false);
    this.open();
    return { ok: true };
  }

  private failed(now: number): { ok: boolean; wait?: number } {
    this.failures++;
    if (this.failures < 5) return { ok: false };
    this.blockedUntil = now + 30_000 * Math.min(10, this.failures - 4);
    return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
  }

  private open(): void {
    this.failures = 0;
    this.locked = false;
    for (const w of this.windows) {
      w.setLocked(false);
      w.send(false);
    }
  }

  /** The password check used outside the lock screen, with the same limit on guessing. */
  attempt(password: string): { ok: boolean; wait?: number } {
    const now = Date.now();
    if (now < this.blockedUntil) return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
    if (!this.verify(password)) return this.failed(now);
    this.failures = 0;
    return { ok: true };
  }

  lockNow(): void {
    if (!this.active() || !this.windows.size) return;
    this.locked = true;
    for (const w of this.windows) {
      w.setLocked(true);
      w.send(true);
    }
  }

  unlock(password: string): { ok: boolean; wait?: number } {
    if (!this.locked) return { ok: true };
    const now = Date.now();
    if (now < this.blockedUntil) return { ok: false, wait: Math.ceil((this.blockedUntil - now) / 1000) };
    if (!this.verify(password)) return this.failed(now);
    this.open();
    return { ok: true };
  }

  private checkIdle(): void {
    const mins = settings.get<number>('privacy.lockIdle');
    if (this.locked || !mins || !this.active()) return;
    if (powerMonitor.getSystemIdleTime() >= mins * 60) this.lockNow();
  }
}

export const lock = new LockService();
