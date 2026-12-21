// Opens the real app without a visible window, in an empty data folder, and tries the main features.
// Usage: npm run test:e2e   (needs Windows; run "npm run build" first)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const PORT = 9341;
const electron = createRequire(import.meta.url)('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zelvo-e2e-'));
let app = null;

/** Waits until fn gives something truthy; the last value is part of the error. */
async function until(what, fn, ms = 15000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(100);
  }
  throw new Error(`timed out: ${what} (last: ${JSON.stringify(last)})`);
}

async function page(part) {
  const target = await until('page ' + part, async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(p => p.url.includes(part)));
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection to ' + part)); });
  let id = 0;
  const run = expression => new Promise((ok, no) => {
    const n = ++id;
    const timer = setTimeout(() => no(new Error('no answer: ' + expression.slice(0, 80))), 15000);
    ws.addEventListener('message', function on(m) {
      const d = JSON.parse(m.data);
      if (d.id !== n) return;
      clearTimeout(timer);
      ws.removeEventListener('message', on);
      if (d.result?.exceptionDetails) no(new Error(d.result.exceptionDetails.exception?.description ?? 'page error'));
      else ok(d.result?.result?.value);
    });
    ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const call = (...args) => run(`${part.includes('/ui/') ? 'zelvoUI' : 'zelvo'}.invoke(${args.map(a => JSON.stringify(a)).join(',')})`);
  return { run, call };
}
const UI = '/dist/ui/index.html';

async function start() {
  app = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + dir, 'zelvo://newtab/'], { stdio: 'ignore', env: { ...process.env, ZELVO_HIDDEN: '1' } });
}
async function stop() {
  if (!app) return;
  const done = new Promise(r => app.on('exit', r));
  if (app.exitCode === null) {
    try {
      const ui = await page(fs.existsSync(path.join(dir, 'e2e-gate')) ? 'gate.html' : UI);
      ui.call('action', 'app.quit').catch(() => {});
    } catch { /* already gone */ }
    if (await Promise.race([done, sleep(6000).then(() => 'late')]) === 'late') app.kill();
  }
  app = null;
  await sleep(700);
}

const server = http.createServer((_q, r) => {
  r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end('<title>Deneme sayfası</title><meta name="author" content="Ali Veli"><meta property="og:site_name" content="Örnek"><meta property="article:published_time" content="2024-03-05"><p>merhaba</p>');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const site = `http://127.0.0.1:${server.address().port}/`;

const PASSWORD = 'deneme-1234';
const tests = {
  'opens with a new tab': async () => {
    await start();
    const ui = await page(UI);
    await until('a tab', () => ui.run(`document.querySelectorAll('.tab').length`));
    const nt = await page('zelvo://newtab');
    await until('the search box', () => nt.run(`!!document.querySelector('#search')`));
  },
  'every page of Zelvo opens without an error': async () => {
    const ui = await page(UI);
    const nt = await page('zelvo://newtab');
    const pages = fs.readdirSync('src/pages').filter(f => f.endsWith('.html') && !['newtab.html', 'error.html', 'shot.html', 'annotate.html', 'reader.html', 'picker.html', 'gate.html'].includes(f)).map(f => f.replace('.html', ''));
    assert.ok(pages.length > 15);
    for (const name of pages) {
      await ui.call('nav.goNewTab', `zelvo://${name}/`);
      const p = await page(`zelvo://${name}/`);
      await until(name + ' to have text', () => p.run(`document.readyState === 'complete' && document.body.innerText.trim().length > 3`));
      await ui.call('action', 'tab.close');
    }
    assert.ok(nt);
  },
  'opens a website, bookmarks it and keeps it in history': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site);
    const p = await page(site);
    await until('the page', () => p.run(`document.body.innerText.includes('merhaba')`));
    assert.equal(await p.run('typeof process + typeof require + typeof zelvo'), 'undefinedundefinedundefined');
    await ui.call('action', 'bookmark.toggle');
    const nt = await page('zelvo://newtab');
    await until('history', async () => (await nt.call('history.list', '', 0, 0)).some(e => e.url === site));
    assert.equal(await ui.call('bookmarks.isBookmarked', site), true);
  },
  'makes a reference from the page': async () => {
    const ui = await page(UI);
    await ui.call('action', 'page.cite');
    const c = await page('zelvo://cite');
    await until('the reference', async () => (await c.run(`document.querySelector('.r p')?.textContent`))?.startsWith('Veli, A. (2024, 5 Mart). Deneme sayfası.'));
  },
  'settings: finds the password box and changes a switch': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', 'zelvo://settings/');
    const s = await page('zelvo://settings');
    await until('settings', () => s.run(`!!document.querySelector('[data-row]')`));
    await s.run(`(() => { const q = document.querySelector('#q'); q.value = 'şifre'; q.dispatchEvent(new Event('input')); })()`);
    assert.equal(await s.run(`!!document.querySelector('[data-form="lock"] input[name="next"]')`), true);
    await s.call('settings.set', 'appearance.toolbarPos', 'bottom');
    await s.call('look.reset');
    assert.equal((await s.call('settings.all'))['appearance.toolbarPos'], 'top');
  },
  'start password: locks, refuses a wrong one, opens a locked site': async () => {
    const ui = await page(UI);
    const s = await page('zelvo://settings');
    const set = await s.call('lock.setPassword', '', PASSWORD);
    assert.match(set.code, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    await s.call('settings.set', 'privacy.lockEnabled', true);
    await s.call('sitelock.add', '127.0.0.1');
    await ui.call('nav.goNewTab', site + 'gizli');
    const e = await page('zelvo://error/?code=sitelock');
    assert.equal((await e.call('sitelock.unlock', site, 'yanlis')).ok, false);
    assert.equal((await e.call('sitelock.unlock', site, PASSWORD)).ok, true);
    assert.equal((await s.call('sitelock.remove', '127.0.0.1', PASSWORD)).ok, true);
    await s.call('lock.now');
    await until('the lock screen', () => ui.run(`!document.getElementById('lockscreen').hidden`));
    assert.equal(await ui.call('suggest', 'deneme'), null);
    assert.equal((await ui.call('lock.unlock', 'yanlis')).ok, false);
    assert.equal((await ui.call('lock.unlock', PASSWORD)).ok, true);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  const t = Date.now();
  try {
    await fn();
    console.log(`ok    ${name} (${Date.now() - t} ms)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.stack}`);
  }
}
await stop();
server.close();
fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
