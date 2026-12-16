// K1/K2: helpers for sharing on the local network. No server on the internet is involved.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

export interface SyncData {
  bookmarks: { url: string; title: string; folder: string }[];
  notes: { id: string; title: string; body: string; updated: number }[];
}

const key = (code: string, salt: Buffer) => scryptSync(code.replace(/[\s-]/g, '').toUpperCase(), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

/** salt(16) | iv(12) | tag(16) | ciphertext */
export function sealData(data: SyncData, code: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(code, salt), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return Buffer.concat([salt, iv, c.getAuthTag(), body]);
}

/** Throws on a wrong code, a changed file or unexpected content. */
export function openData(blob: Buffer, code: string): SyncData {
  const d = createDecipheriv('aes-256-gcm', key(code, blob.subarray(0, 16)), blob.subarray(16, 28), { authTagLength: 16 });
  d.setAuthTag(blob.subarray(28, 44));
  const o = JSON.parse(Buffer.concat([d.update(blob.subarray(44)), d.final()]).toString('utf8'));
  const str = (v: unknown) => typeof v === 'string';
  return {
    bookmarks: (Array.isArray(o.bookmarks) ? o.bookmarks : []).filter((b: SyncData['bookmarks'][number]) => str(b?.url) && /^(https?|file):/i.test(b.url) && str(b.title) && str(b.folder)),
    notes: (Array.isArray(o.notes) ? o.notes : []).filter((n: SyncData['notes'][number]) => str(n?.id) && str(n.title) && str(n.body) && Number.isFinite(n.updated)),
  };
}

/** Twelve characters without look-alikes, about 59 bits. */
export function pairCode(): string {
  const set = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  while (out.length < 12) {
    const b = randomBytes(1)[0];
    if (b < 256 - (256 % set.length)) out += set[b % set.length];
  }
  return out.replace(/(.{4})(?=.)/g, '$1-');
}

/** A file name that cannot leave its folder or hide its type on Windows. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop()!.replace(/[<>:"|?*\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[. ]+$/, '').slice(-150);
  if (!base || /^\.+$/.test(base)) return 'dosya';
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base) ? '_' + base : base;
}
