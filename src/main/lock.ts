import path from 'node:path';
import crypto from 'node:crypto';
import { app, powerMonitor } from 'electron';
import { JsonStore } from './store';
import { settings } from './settings-service';

interface LockData {
  salt: string;
  hash: string;
  /** For a forgotten password: the hash of the code shown once when the password was set. */
  codeSalt?: string;
  codeHash?: string;
}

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
  private windows = new Set<{ setLocked: (on: boolean) => void; send: (on: boolean) => void }>();

  init(): void {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'lock.json'), () => ({}), 0);
    setInterval(() => this.checkIdle(), 30_000).unref();
    powerMonitor.on('lock-screen', () => {
      if (this.active()) this.lockNow();
    });
  }

  /** One entry per window; returns the function that removes it. The first window starts locked. */
  attach(hooks: { setLocked: (on: boolean) => void; send: (on: boolean) => void }): () => void {
    const first = !this.windows.size;
    this.windows.add(hooks);
    if (first && this.active()) this.lockNow();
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
      this.store.set({});
      this.store.flush();
      settings.set('privacy.lockEnabled', false);
      return { ok: true };
    }
    if (next.length < 4) return { ok: false, error: 'short' };
    const salt = crypto.randomBytes(16).toString('base64');
    // 16 letters and digits without the look-alikes (0/O, 1/I/L), in groups of four.
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const code = Array.from({ length: 16 }, () => abc[crypto.randomInt(abc.length)]).join('').replace(/(.{4})(?!$)/g, '$1-');
    const codeSalt = crypto.randomBytes(16).toString('base64');
    this.store.set({ salt, hash: this.derive(next, salt).toString('base64'), codeSalt, codeHash: this.derive(plain(code), codeSalt).toString('base64') });
    this.store.flush();
    return { ok: true, code };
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
