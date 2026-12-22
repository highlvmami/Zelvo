// M2: password vault encryption. scrypt derives the key from the master password; AES-256-GCM seals the data.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

export interface Entry { id: string; site: string; username: string; password: string; note: string;
  /** B2: the key two-step codes are made from. */
  totp?: string }
export interface Sealed { v: 1; salt: string; iv: string; tag: string; data: string }

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const deriveKey = (master: string, salt: Buffer): Buffer => scryptSync(master.normalize('NFKC'), salt, 32, SCRYPT);

export function seal(entries: Entry[], key: Buffer, salt: Buffer): Sealed {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(entries), 'utf8'), c.final()]);
  return { v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}

/** Throws when the key is wrong or the file was changed. */
export function open(s: Sealed, key: Buffer): Entry[] {
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(s.iv, 'base64'), { authTagLength: 16 });
  d.setAuthTag(Buffer.from(s.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()]).toString('utf8'));
}

/** The host a saved entry belongs to, from "example.com" or a full address. */
export function siteHost(site: string): string {
  try {
    return new URL(site.includes('://') ? site : 'https://' + site).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

/** Exact host or a subdomain of the saved host, never a look-alike. */
export function hostMatches(site: string, pageHost: string): boolean {
  const saved = siteHost(site);
  const host = pageHost.replace(/^www\./, '').toLowerCase();
  return !!saved && saved.includes('.') && (host === saved || host.endsWith('.' + saved));
}

/** G4: weak = short or one kind of character; reused = same password on another entry. Nothing leaves the PC. */
export function passwordIssues(entries: Entry[]): Map<string, { weak: boolean; reused: boolean }> {
  const count = new Map<string, number>();
  for (const e of entries) count.set(e.password, (count.get(e.password) ?? 0) + 1);
  return new Map(entries.map(e => {
    const kinds = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter(r => r.test(e.password)).length;
    const weak = !!e.password && (e.password.length < 10 || (kinds < 2 && e.password.length < 16));
    return [e.id, { weak, reused: !!e.password && count.get(e.password)! > 1 }];
  }));
}

export function randomPassword(length = 20): string {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*?-_';
  let out = '';
  while (out.length < length) {
    const b = randomBytes(1)[0];
    if (b < 256 - (256 % set.length)) out += set[b % set.length];
  }
  return out;
}
