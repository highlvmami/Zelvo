import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { app, net, protocol, type Session } from 'electron';
import { customDir } from './backgrounds';

export const INTERNAL_PAGES = ['newtab', 'settings', 'history', 'bookmarks', 'downloads', 'error', 'about', 'sessions', 'shot', 'reader', 'notes', 'tasks', 'stats', 'welcome', 'watch', 'board', 'macros', 'transfer', 'games', 'reading', 'whatsnew', 'picker', 'convert', 'share', 'annotate', 'passwords', 'kit', 'offline', 'rss', 'timers', 'clipboard', 'qr', 'badges', 'cite', 'cards', 'shortcuts', 'pdftools'];

export function registerSchemes(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'zelvo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

function within(root: string, rel: string): string | null {
  const p = path.normalize(path.join(root, rel));
  return p.startsWith(path.normalize(root + path.sep)) ? p : null;
}

const CSP = "default-src 'self' zelvo:; img-src 'self' zelvo: data: https: http:; style-src 'self' 'unsafe-inline'; script-src 'self'; media-src zelvo: data:; connect-src 'self'";

/** Serves zelvo://<page>/ (internal pages), zelvo://assets/... and zelvo://userbg/... */
export function handleProtocol(ses: Session): void {
  const pagesRoot = path.join(app.getAppPath(), 'dist', 'pages');
  const assetsRoot = path.join(app.getAppPath(), 'assets');
  ses.protocol.handle('zelvo', async req => {
    const u = new URL(req.url);
    const host = u.hostname;
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    let file: string | null = null;
    if (host === 'assets') file = within(assetsRoot, rel);
    else if (host === 'userbg') file = within(customDir(), rel);
    else if (INTERNAL_PAGES.includes(host)) {
      if (!rel) rel = host + '.html';
      file = within(pagesRoot, rel);
    }
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    if (file.endsWith('.html')) headers.set('Content-Security-Policy', CSP);
    if (file.endsWith('.svg')) headers.set('content-type', 'image/svg+xml');
    return new Response(res.body, { status: res.status, headers });
  });
}
