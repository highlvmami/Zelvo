// B1: the data files sealed with AES-256-GCM. A random data key does the sealing; that key is itself
// kept twice, wrapped once by the start password and once by the recovery code.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

export interface SealedFile { zelvo: 'sealed'; v: 1; iv: string; tag: string; data: string }
export interface WrappedKey { salt: string; iv: string; tag: string; data: string }

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function encrypt(plain: Buffer, key: Buffer, aad: string): { iv: string; tag: string; data: string } {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const data = Buffer.concat([c.update(plain), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}

function decrypt(s: { iv: string; tag: string; data: string }, key: Buffer, aad: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(s.iv, 'base64'), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(s.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()]);
}

export const isSealed = (v: unknown): v is SealedFile => !!v && typeof v === 'object' && (v as SealedFile).zelvo === 'sealed';

/** The file's name is part of the seal, so one sealed file cannot be passed off as another. */
export const sealJson = (value: unknown, key: Buffer, name: string): SealedFile => ({ zelvo: 'sealed', v: 1, ...encrypt(Buffer.from(JSON.stringify(value), 'utf8'), key, name) });

/** Throws when the key is wrong or the file was changed. */
export const openJson = (s: SealedFile, key: Buffer, name: string): unknown => JSON.parse(decrypt(s, key, name).toString('utf8'));

export function wrapKey(dataKey: Buffer, secret: string): WrappedKey {
  const salt = randomBytes(16);
  return { salt: salt.toString('base64'), ...encrypt(dataKey, scryptSync(secret.normalize('NFC'), salt, 32, SCRYPT), 'key') };
}

export function unwrapKey(w: WrappedKey, secret: string): Buffer | null {
  try {
    return decrypt(w, scryptSync(secret.normalize('NFC'), Buffer.from(w.salt, 'base64'), 32, SCRYPT), 'key');
  } catch {
    return null;
  }
}
