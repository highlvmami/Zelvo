import fs from 'node:fs';
import path from 'node:path';
import { app, net, type Session } from 'electron';
import { settings } from './settings-service';
import { parseHostList } from '../shared/hostlist';

// E3: public lists of malware and phishing hosts, checked on this computer only.
const LISTS = {
  malware: 'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-hosts.txt',
  phishing: 'https://malware-filter.gitlab.io/malware-filter/phishing-filter-hosts.txt',
};
const DAY = 86_400_000;

class Safety {
  private sets = new Map<string, Set<string>>();
  private allowed = new Set<string>();
  private dir = '';

  init(): void {
    this.dir = path.join(app.getPath('userData'), 'safety');
    setImmediate(() => {
      for (const id of Object.keys(LISTS)) {
        try {
          this.sets.set(id, parseHostList(fs.readFileSync(path.join(this.dir, id + '.txt'), 'utf8')));
        } catch {
          /* not downloaded yet */
        }
      }
    });
    setTimeout(() => void this.refresh(), 12_000).unref();
    setInterval(() => void this.refresh(), DAY / 4).unref();
  }

  private async refresh(): Promise<void> {
    if (!settings.get<boolean>('privacy.safety')) return;
    fs.mkdirSync(this.dir, { recursive: true });
    for (const [id, url] of Object.entries(LISTS)) {
      const file = path.join(this.dir, id + '.txt');
      try {
        if (fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < DAY) continue;
        const res = await net.fetch(url);
        if (!res.ok) continue;
        const text = await res.text();
        const set = parseHostList(text);
        // A broken or empty download must not wipe the list that works.
        if (set.size < 100) continue;
        await fs.promises.writeFile(file, text);
        this.sets.set(id, set);
      } catch {
        /* offline: keep what we have */
      }
    }
  }

  blocks(url: string): boolean {
    if (!settings.get<boolean>('privacy.safety')) return false;
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      return !this.allowed.has(u.hostname) && [...this.sets.values()].some(s => s.has(u.hostname));
    } catch {
      return false;
    }
  }

  /** "Open anyway": until Zelvo closes. */
  allow(url: string): void {
    try {
      this.allowed.add(new URL(url).hostname);
    } catch {
      /* ignore */
    }
  }
}

export const safety = new Safety();

export interface CertInfo { issuer: string; from: number; to: number; fingerprint: string }
const certs = new Map<string, CertInfo>();

/** E6: remembers each host's certificate for the site panel; Chromium still does the verifying. */
export function watchCertificates(ses: Session): void {
  ses.setCertificateVerifyProc((req, done) => {
    const c = req.certificate;
    certs.set(req.hostname, { issuer: c.issuerName, from: c.validStart, to: c.validExpiry, fingerprint: c.fingerprint });
    done(-3);
  });
}

export const certificateFor = (host: string): CertInfo | undefined => certs.get(host);
