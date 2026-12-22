// B2: two-step codes (RFC 6238), from the key or the otpauth:// address a site gives.
import { createHmac } from 'node:crypto';

export interface Totp { secret: string; digits: number; period: number; algorithm: 'SHA1' | 'SHA256' | 'SHA512' }

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decode32(s: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of s) {
    value = (value << 5) | ABC.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 255);
      value &= (1 << bits) - 1;
    }
  }
  return Buffer.from(out);
}

/** Null when the text is not a usable key. */
export function parseTotp(input: string): Totp | null {
  let secret = input.trim();
  let digits = 6;
  let period = 30;
  let algorithm: Totp['algorithm'] = 'SHA1';
  if (/^otpauth:/i.test(secret)) {
    let u: URL;
    try {
      u = new URL(secret);
    } catch {
      return null;
    }
    if (u.hostname.toLowerCase() !== 'totp') return null;
    secret = u.searchParams.get('secret') ?? '';
    digits = Number(u.searchParams.get('digits') ?? 6);
    period = Number(u.searchParams.get('period') ?? 30);
    const a = (u.searchParams.get('algorithm') ?? 'SHA1').toUpperCase().replace('-', '');
    if (a !== 'SHA1' && a !== 'SHA256' && a !== 'SHA512') return null;
    algorithm = a;
  }
  secret = secret.toUpperCase().replace(/[\s=-]/g, '');
  if (!/^[A-Z2-7]{16,256}$/.test(secret) || ![6, 7, 8].includes(digits) || !(Number.isInteger(period) && period >= 10 && period <= 300)) return null;
  return { secret, digits, period, algorithm };
}

export function totpCode(t: Totp, now = Date.now()): { code: string; left: number; period: number } {
  const seconds = Math.floor(now / 1000);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(seconds / t.period)));
  const h = createHmac(t.algorithm.toLowerCase(), decode32(t.secret)).update(counter).digest();
  const n = h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff;
  return { code: String(n % 10 ** t.digits).padStart(t.digits, '0'), left: t.period - (seconds % t.period), period: t.period };
}
