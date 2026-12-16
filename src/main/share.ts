import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { EventEmitter } from 'node:events';
import { app, Notification } from 'electron';
import { bookmarks } from './bookmarks';
import { notes } from './notes';
import { settings } from './settings-service';
import { qrSvg } from './pagetools';
import { openData, pairCode, safeFileName, sealData, type SyncData } from '../shared/share';

// K1: a phone on the same network sends links and files. K2: two PCs merge bookmarks and notes, encrypted.
// Both servers are off until the user starts them and stop by themselves after ten minutes without use.
const IDLE_MS = 10 * 60_000;
const MAX_FILE = 1024 * 1024 * 1024;
const MAX_SYNC = 20 * 1024 * 1024;

export interface Received { kind: 'text' | 'file'; value: string; at: number }

function lanAddress(): string {
  const all = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal) as os.NetworkInterfaceInfo[];
  const home = all.find(i => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));
  return (home ?? all[0])?.address ?? '127.0.0.1';
}

const limit = (max: number) => {
  let n = 0;
  return new Transform({ transform(chunk, _e, cb) { cb((n += chunk.length) > max ? new Error('too large') : null, chunk); } });
};

async function read(req: http.IncomingMessage, max: number): Promise<Buffer> {
  const parts: Buffer[] = [];
  let n = 0;
  for await (const c of req) {
    if ((n += c.length) > max) throw new Error('too large');
    parts.push(c as Buffer);
  }
  return Buffer.concat(parts);
}

const local = (): SyncData => ({
  bookmarks: bookmarks.list().map(b => ({ url: b.url, title: b.title, folder: b.folder })),
  notes: notes.list(),
});

function merge(d: SyncData): { bookmarks: number; notes: number } {
  return { bookmarks: bookmarks.addMany(d.bookmarks), notes: notes.merge(d.notes) };
}

const phonePage = (tr: boolean) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zelvo</title>
<style>body{font:16px system-ui;max-width:480px;margin:24px auto;padding:0 16px}textarea,input,button{width:100%;box-sizing:border-box;font:inherit;padding:12px;margin:6px 0;border-radius:10px;border:1px solid #ccc}button{background:#4f46e5;color:#fff;border:0}</style>
<h2>Zelvo</h2><textarea id="t" rows="3" placeholder="${tr ? 'Bağlantı ya da metin' : 'Link or text'}"></textarea><button id="st">${tr ? 'Bilgisayara gönder' : 'Send to computer'}</button>
<input type="file" id="f" multiple><button id="sf">${tr ? 'Dosyayı gönder' : 'Send file'}</button><p id="m"></p>
<script>
const say = x => m.textContent = x, ok = ${JSON.stringify(tr ? 'Gönderildi.' : 'Sent.')}, bad = ${JSON.stringify(tr ? 'Gönderilemedi.' : 'Could not send.')};
const post = (p, body) => fetch(location.pathname + p, { method: 'POST', body }).then(r => { if (!r.ok) throw 0; });
st.onclick = () => post('/text', t.value).then(() => { t.value = ''; say(ok); }).catch(() => say(bad));
sf.onclick = async () => { try { for (const x of f.files) { say(x.name + '…'); await post('/file?name=' + encodeURIComponent(x.name), x); } say(ok); } catch { say(bad); } };
</script>`;

class Share extends EventEmitter {
  private phone: { server: http.Server; url: string; qr: string } | null = null;
  private sync: { server: http.Server; address: string; code: string } | null = null;
  private timers = new Map<http.Server, NodeJS.Timeout>();
  private inbox: Received[] = [];

  private touch(server: http.Server): void {
    clearTimeout(this.timers.get(server));
    const t = setTimeout(() => (server === this.phone?.server ? this.stopPhone() : this.stopSync()), IDLE_MS);
    t.unref();
    this.timers.set(server, t);
  }

  private close(server: http.Server): void {
    clearTimeout(this.timers.get(server));
    this.timers.delete(server);
    server.close();
    server.closeAllConnections();
  }

  private listen(server: http.Server): Promise<number> {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '0.0.0.0', () => resolve((server.address() as { port: number }).port));
    });
  }

  state() {
    return {
      phone: this.phone && { url: this.phone.url, qr: this.phone.qr },
      sync: this.sync && { address: this.sync.address, code: this.sync.code },
      inbox: this.inbox,
      folder: this.folder(),
    };
  }

  folder(): string {
    return path.join(app.getPath('downloads'), 'Zelvo-Telefon');
  }

  private receive(kind: Received['kind'], value: string): void {
    this.inbox = [{ kind, value, at: Date.now() }, ...this.inbox].slice(0, 100);
    const tr = settings.get('general.language') === 'tr';
    if (Notification.isSupported()) new Notification({ title: 'Zelvo', body: (tr ? 'Telefondan geldi: ' : 'Received from phone: ') + value.slice(0, 120) }).show();
    this.emit('change');
  }

  async startPhone(): Promise<void> {
    if (this.phone) return;
    const token = crypto.randomBytes(16).toString('hex');
    let host = '';
    const server = http.createServer(async (req, res) => {
      const reply = (status: number, body = '', type = 'text/plain') => {
        res.writeHead(status, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
        res.end(body);
      };
      try {
        const u = new URL(req.url ?? '/', 'http://x');
        // The Host check stops a web page from reaching this server through a rebound domain name.
        if (req.headers.host !== host || !u.pathname.startsWith('/' + token)) return reply(404);
        this.touch(server);
        const route = u.pathname.slice(token.length + 1);
        if (req.method === 'GET' && !route) return reply(200, phonePage(settings.get('general.language') === 'tr'), 'text/html');
        if (req.method === 'POST' && route === '/text') {
          const text = (await read(req, 20_000)).toString('utf8').trim();
          if (text) this.receive('text', text);
          return reply(200);
        }
        if (req.method === 'POST' && route === '/file') {
          fs.mkdirSync(this.folder(), { recursive: true });
          const name = safeFileName(u.searchParams.get('name') ?? '');
          const ext = path.extname(name);
          let target = path.join(this.folder(), name);
          for (let i = 2; fs.existsSync(target); i++) target = path.join(this.folder(), `${name.slice(0, name.length - ext.length)} (${i})${ext}`);
          try {
            await pipeline(req, limit(MAX_FILE), fs.createWriteStream(target, { flags: 'wx' }));
          } catch (e) {
            fs.rmSync(target, { force: true });
            throw e;
          }
          this.receive('file', path.basename(target));
          return reply(200);
        }
        reply(404);
      } catch {
        if (!res.headersSent) reply(400);
      }
    });
    const port = await this.listen(server);
    host = `${lanAddress()}:${port}`;
    const url = `http://${host}/${token}`;
    this.phone = { server, url, qr: await qrSvg(url) };
    this.touch(server);
    this.emit('change');
  }

  stopPhone(): void {
    if (!this.phone) return;
    this.close(this.phone.server);
    this.phone = null;
    this.emit('change');
  }

  async startSync(): Promise<void> {
    if (this.sync) return;
    const code = pairCode();
    let failures = 0;
    const server = http.createServer(async (req, res) => {
      try {
        if (req.method !== 'POST' || req.url !== '/sync') return void res.writeHead(404).end();
        const body = await read(req, MAX_SYNC);
        let theirs: SyncData;
        try {
          theirs = openData(body, code);
        } catch {
          res.writeHead(403).end();
          if (++failures >= 5) this.stopSync();
          return;
        }
        const reply = sealData(local(), code);
        merge(theirs);
        res.writeHead(200).end(reply);
        res.on('finish', () => this.stopSync()); // one successful exchange per code
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    const port = await this.listen(server);
    this.sync = { server, address: `${lanAddress()}:${port}`, code };
    this.touch(server);
    this.emit('change');
  }

  stopSync(): void {
    if (!this.sync) return;
    this.close(this.sync.server);
    this.sync = null;
    this.emit('change');
  }

  async connect(address: string, code: string): Promise<{ ok: boolean; bookmarks?: number; notes?: number }> {
    if (!/^[\d.]{7,15}:\d{2,5}$/.test(address.trim())) return { ok: false };
    try {
      const res = await fetch(`http://${address.trim()}/sync`, { method: 'POST', body: new Uint8Array(sealData(local(), code)), signal: AbortSignal.timeout(20_000) });
      if (!res.ok) return { ok: false };
      return { ok: true, ...merge(openData(Buffer.from(await res.arrayBuffer()), code)) };
    } catch {
      return { ok: false };
    }
  }

  /** For two PCs that are not on the same network: the same sealed data as a file. */
  exportFile(target: string, password: string): void {
    fs.writeFileSync(target, sealData(local(), password));
  }

  importFile(source: string, password: string): { ok: boolean; bookmarks?: number; notes?: number } {
    try {
      if (fs.statSync(source).size > MAX_SYNC) return { ok: false };
      return { ok: true, ...merge(openData(fs.readFileSync(source), password)) };
    } catch {
      return { ok: false };
    }
  }
}

export const share = new Share();
