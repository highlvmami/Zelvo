// Opens the real app without a visible window, in an empty data folder, and tries the main features.
// Usage: npm run test:e2e   (needs Windows; run "npm run build" first)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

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
  const send = (method, params) => ws.send(JSON.stringify({ id: ++id, method, params }));
  const on = (method, fn) => ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.method === method) fn(d.params); });
  return { run, call, send, on };
}
const UI = '/dist/ui/index.html';

async function start(what = 'zelvo://newtab/') {
  app = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + dir, what], { stdio: 'ignore', env: { ...process.env, ZELVO_HIDDEN: '1' } });
}
/** What clicking a shortcut does while Zelvo runs: a second start that hands its arguments over and ends. */
const again = arg => new Promise(r => spawn(electron, ['.', '--user-data-dir=' + dir, arg], { stdio: 'ignore', env: { ...process.env, ZELVO_HIDDEN: '1' } }).on('exit', r));
const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
async function stop() {
  if (!app) return;
  const done = new Promise(r => app.on('exit', r));
  if (app.exitCode === null) {
    try {
      const ui = await page(UI);
      ui.call('action', 'app.quit').catch(() => {});
    } catch { /* already gone */ }
    if (await Promise.race([done, sleep(6000).then(() => 'late')]) === 'late') app.kill();
  }
  app = null;
  await sleep(700);
}

const hits = [];
const server = http.createServer((q, r) => {
  hits.push(q.url);
  if (q.url === '/uygulama.json') {
    r.setHeader('content-type', 'application/json');
    return r.end(JSON.stringify({ name: 'Deneme Uygulaması', short_name: 'Deneme: Uyg', start_url: '/baslangic', icons: [{ src: '/simge.svg', sizes: '512x512' }] }));
  }
  if (q.url === '/simge.svg') {
    r.setHeader('content-type', 'image/svg+xml');
    return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="red"/></svg>');
  }
  if (q.url === '/bitmez.png') return; // never answered
  if (q.url === '/yavas') {
    r.setHeader('content-type', 'text/html; charset=utf-8');
    return r.end('<title>Yavaş</title><p>çilek elma çilek</p><img src="/bitmez.png">');
  }
  if (q.url === '/tablo') {
    r.setHeader('content-type', 'text/html; charset=utf-8');
    return r.end('<title>Tablo</title><table><thead><tr><th id="ad">Ad</th><th id="fiyat">Fiyat</th></tr></thead><tbody><tr><td>Çilek</td><td>1.250,50 TL</td></tr><tr><td>Elma</td><td>90 TL</td></tr><tr><td>Çay</td><td></td></tr><tr><td>Erik</td><td>700 TL</td></tr></tbody></table>');
  }
  if (q.url.startsWith('/giris')) r.setHeader('set-cookie', 'hesap=' + q.url.slice(7) + '; Max-Age=9999; Path=/');
  r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end('<title>Deneme sayfası</title><link rel="manifest" href="/uygulama.json"><meta name="author" content="Ali Veli"><meta property="og:site_name" content="Örnek"><meta property="article:published_time" content="2024-03-05"><p>merhaba</p><a id="mail" href="mailto:ali@ornek.com?subject=Selam">yaz</a><i id="kim">' + (q.headers.cookie ?? 'yok') + '</i>');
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
  'a workspace with its own sign-ins is a second account': async () => {
    const ui = await page(UI);
    const s = await page('zelvo://settings');
    const who = async (path, want) => {
      await ui.call('nav.goNewTab', site + path);
      const p = await page(site + path);
      await until('the account in ' + path, async () => (await p.run(`document.getElementById('kim')?.textContent`)) === want);
      await ui.call('action', 'tab.close');
    };
    await s.call('settings.set', 'tabs.spacesEnabled', true);
    await s.call('settings.set', 'tabs.spaces', 'Bir, İki');
    await who('giris/ilk', 'yok');
    await who('a1', 'hesap=ilk');
    // The open tab is loaded again in the new session, so it is not signed in there.
    await ui.call('nav.goNewTab', site + 'acik');
    await page(site + 'acik');
    const before = hits.filter(h => h === '/acik').length;
    await ui.call('settings.set', 'tabs.isolated', 'Bir');
    await until('a reload', () => hits.filter(h => h === '/acik').length > before);
    const open = await page(site + 'acik');
    await until('no account', async () => (await open.run(`document.getElementById('kim')?.textContent`)) === 'yok');
    await ui.call('action', 'tab.close');
    await who('giris/ikinci', 'yok');
    await who('a2', 'hesap=ikinci');
    await ui.call('settings.set', 'tabs.isolated', '');
    await who('a3', 'hesap=ilk');
  },
  'search filters: the open results change with them': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site + 'arama');
    const p = await page(site + 'arama');
    // Google itself is not asked: its address is answered here.
    const asked = [];
    p.on('Fetch.requestPaused', e => {
      if (e.resourceType === 'Document') asked.push(e.request.url);
      p.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body: Buffer.from('<title>s</title><div id="search"><a href="https://baska.com/"><h3 id="iki">İki</h3></a><div id="rso"><div><a href="https://tr.ornek.com/x"><h3 id="bir">Bir</h3></a></div><div><div id="ic"><a href="/goto?url=X"><h3 id="uc">Üç</h3><cite>https://www.a.com<span> › yol</span></cite></a></div></div><div id="dis"><div><a href="/goto?url=Y"><h3>Dört</h3><cite>https://disarida.com › x</cite></a></div></div><div id="adli"><a href="/goto?url=Z"><h3>Beş</h3><span>Medium · Ali</span></a></div><div id="kutu"><b>Videolar</b><div id="v1" data-hveid="1"><img><a href="/goto?url=1"><span>Film</span><span>YouTube · Ali</span><i>8:21</i></a></div><div id="v2" data-hveid="2"><img><div data-curl="https://www.a.com/film">Film</div><span>TV · Ali</span></div></div><div id="kutu2"><b>Görseller</b><div data-hveid="3"><img><a href="/goto?url=3"><span>Resim</span><em>Bir Yer</em></a></div><div data-hveid="4"><img><a href="/goto?url=4"><span>Resim</span><em>Medium</em></a></div></div></div></div>').toString('base64') });
    });
    p.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*google.com/*' }] });
    const q = async want => until('the search ' + want, () => { const u = asked.length && new URL(asked.at(-1)); return u && u.hostname + ' ' + u.searchParams.get('q') + ' ' + (u.searchParams.get('tbs') ?? '') === want; });
    const click = sel => ui.run(`document.querySelector('#searchbar ${sel}').click()`);
    await ui.call('settings.set', 'search.lessonSites', 'a.com, b.com');
    await ui.call('settings.set', 'search.workSites', 'c.com, d.com');
    await ui.call('nav.go', 'kedi');
    await q('www.google.com kedi ');
    await until('the filter bar', () => ui.run(`!document.getElementById('searchbar').hidden`));
    await click('[data-mode="lesson"]');
    await q('www.google.com kedi (site:a.com OR site:b.com) ');
    // Google adds other sites to a long list of sites; those are taken off the page.
    const seen = () => p.run(`['ic', 'dis', 'adli', 'v1', 'v2', 'kutu2'].filter(i => document.getElementById(i)?.offsetHeight).join()`);
    await until('other sites hidden', async () => (await seen()) === 'ic,v2');
    await click('[data-mode="work"]');
    await q('www.google.com kedi (site:c.com OR site:d.com) ');
    await ui.call('settings.set', 'search.time', 'w');
    await q('www.google.com kedi (site:c.com OR site:d.com) qdr:w');
    await ui.call('search.site', 'c.com');
    await q('www.google.com kedi site:c.com qdr:w');
    await until('the site on the bar', () => ui.run(`document.querySelector('#searchbar [data-site]')?.textContent.includes('c.com')`));
    await click('[data-site]');
    await q('www.google.com kedi (site:c.com OR site:d.com) qdr:w');
    await until('the clear button', () => ui.run(`!!document.querySelector('#searchbar [data-clear]')`));
    await click('[data-clear]');
    await q('www.google.com kedi ');
    await click('[data-mode="academic"]');
    await q('scholar.google.com kedi ');
    await until('the bar on Scholar', () => ui.run(`document.querySelector('#searchbar .on')?.dataset.mode === 'academic' && !document.getElementById('searchbar').hidden`));
    await click('[data-mode="none"]');
    await q('www.google.com kedi ');
    await until('all results', async () => (await seen()) === 'ic,dis,adli,v1,v2,kutu2');
    // The word boxes write into the search and are filled in from it.
    await click('[data-words]');
    await until('the word boxes', () => ui.run(`!document.getElementById('searchwords').hidden`));
    await ui.run(`(() => { const f = document.getElementById('searchwords').elements; f.namedItem('exact').value = 'van kedisi'; f.namedItem('without').value = 'köpek'; f.namedItem('title').value = 'bakım'; document.querySelector('#searchwords .go').click(); })()`);
    await q('www.google.com kedi "van kedisi" intitle:bakım -köpek ');
    await click('[data-mode="lesson"]');
    await q('www.google.com kedi "van kedisi" intitle:bakım -köpek (site:a.com OR site:b.com) ');
    await click('[data-mode="none"]');
    await q('www.google.com kedi "van kedisi" intitle:bakım -köpek ');
    await until('the boxes filled in', async () => (await ui.run(`[...document.querySelectorAll('#searchwords input')].map(i => i.value).join()`)) === 'van kedisi,köpek,bakım');
    await ui.run(`(() => { document.querySelectorAll('#searchwords input').forEach(i => (i.value = '')); document.querySelector('#searchwords .go').click(); })()`);
    await q('www.google.com kedi ');
    await click('[data-words]');
    const star = id => p.run(`getComputedStyle(document.getElementById('${id}'), '::before').content`);
    await until('the page', async () => (await star('bir')) === 'none');
    await ui.call('settings.set', 'search.favorites', 'ornek.com, a.com');
    await until('a star', async () => (await star('bir')).includes('★') && (await star('uc')).includes('★'));
    assert.equal(await star('iki'), 'none');
    await ui.call('settings.set', 'search.favorites', '');
    await until('no star', async () => (await star('bir')) === 'none');
    const n = asked.length;
    await sleep(500);
    assert.equal(asked.length, n);
    for (const k of ['search.lessonSites', 'search.workSites']) await (await page('zelvo://settings')).call('settings.reset', k);
    await ui.call('action', 'tab.close');
    assert.equal(await until('no bar', () => ui.run(`document.getElementById('searchbar').hidden`)), true);
  },
  'own data: tags, notes, history by site, the search for everything': async () => {
    const ui = await page(UI);
    const s = await page('zelvo://settings');
    const [b] = await s.call('bookmarks.list', '');
    await s.call('bookmarks.update', b.id, { tags: ['okul', ' #Okul', 'ödev'] });
    await s.call('bookmarks.add', 'https://etiketsiz.ornek/', 'Etiketsiz');
    const note = await s.call('notes.create', 'Alışveriş\nçilek al');
    await ui.call('nav.goNewTab', 'zelvo://bookmarks/');
    const p = await page('zelvo://bookmarks');
    const rows = () => p.run(`document.querySelectorAll('.list-row').length`);
    await until('both bookmarks', async () => (await rows()) === 2);
    await p.run(`document.querySelector('.tagrow [data-tag="okul"]').click()`);
    assert.equal(await rows(), 1);
    await ui.call('action', 'tab.close');
    const find = async (q, only) => (await ui.call('command.search', q, false, only)).found.map(f => f.kind + ':' + f.title);
    assert.deepEqual(await find('CILEK', ''), ['note:Alışveriş']);
    assert.deepEqual(await find('odev', 'bookmark'), ['bookmark:' + b.title]);
    assert.deepEqual(await find('', 'note'), ['note:Alışveriş']);
    assert.ok((await find('deneme', 'history')).length >= 1);
    await ui.call('settings.set', 'privacy.shareMode', true);
    assert.deepEqual(await find('CILEK', 'note'), []);
    await ui.call('settings.set', 'privacy.shareMode', false);
    const list = (...a) => s.call('history.list', '', 0, ...a);
    const all = await list(0, 0, '');
    assert.ok(all.length > 0);
    assert.ok((await list(0, 0, '127.0.0.1')).every(e => e.url.includes('127.0.0.1')));
    assert.deepEqual(await list(0, 0, '0.0.1'.slice(2) + '.yok'), []);
    assert.deepEqual(await list(Date.now() + 1000, 0, ''), []);
    assert.deepEqual(await list(0, 1000, ''), []);
    await ui.call('nav.goNewTab', 'zelvo://notes/#' + note.id);
    const n = await page('zelvo://notes');
    await until('the note', async () => (await n.run(`document.querySelector('#body').value`)).includes('çilek'));
    await ui.call('action', 'tab.close');
  },
  'tables: search, sort, and back as it was': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site + 'tablo');
    const p = await page(site + 'tablo');
    await until('the table', () => p.run(`document.readyState === 'complete' && !!document.querySelector('table')`));
    const rows = () => p.run(`[...document.querySelectorAll('tbody tr')].filter(r => getComputedStyle(r).display !== 'none').map(r => r.cells[0].textContent).join()`);
    const is = want => until('rows ' + want, async () => (await rows()) === want);
    const bar = async on => {
      await ui.call('action', 'page.tableFilter');
      await until('the bar ' + on, async () => (await p.run(`document.querySelector('table').previousElementSibling?.tagName === 'DIV'`)) === on);
    };
    await bar(true);
    const click = id => p.run(`document.getElementById('${id}').click()`);
    p.send('Input.insertText', { text: 'c' });
    await is('Çilek,Çay');
    await click('fiyat');
    await is('Çilek,Çay');
    await bar(false);
    await is('Çilek,Elma,Çay,Erik');
    await bar(true);
    await click('fiyat');
    await is('Elma,Erik,Çilek,Çay');
    await click('fiyat');
    await is('Çilek,Erik,Elma,Çay');
    await click('fiyat');
    await is('Çilek,Elma,Çay,Erik');
    await bar(false);
    await ui.call('action', 'tab.close');
  },
  'finds several words at once, each in its own colour': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site + 'tablo');
    const p = await page(site + 'tablo');
    await until('the table', () => p.run(`document.readyState === 'complete' && !!document.querySelector('table')`));
    await ui.call('action', 'ui.find');
    await until('the find bar', () => ui.run(`document.getElementById('findbar').offsetHeight > 0`));
    // The bar has a place of its own; pages would cover anything laid over them.
    assert.equal(await ui.run(`document.getElementById('findbar').getBoundingClientRect().bottom <= document.getElementById('content').getBoundingClientRect().top`), true);
    await ui.run(`document.getElementById('find-multi').click()`);
    const type = text => ui.run(`(() => { const i = document.getElementById('find-input'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); })()`);
    const state = () => ui.run(`[...document.querySelectorAll('#find-words button')].map(b => b.textContent).join() + ' ' + document.getElementById('find-count').textContent`);
    const is = want => until('found ' + want, async () => (await state()) === want);
    await type('CILEK "1.250,50 tl" yok TL');
    await is('CILEK 1,1.250,50 tl 1,yok 0,TL 3 1/5');
    assert.equal(await p.run(`[...CSS.highlights].map(h => h[1].size).join()`), '1,1,3,1');
    await ui.run(`document.getElementById('find-next').click()`);
    await is('CILEK 1,1.250,50 tl 1,yok 0,TL 3 2/5');
    await ui.run(`document.querySelector('#find-words [data-w="3"]').click()`);
    await until('one word only', async () => (await state()).endsWith('/3'));
    // "Elma" and "90" stand in cells next to each other and are no word together.
    await type('elma90');
    await until('no such word', async () => (await state()).startsWith('elma90 0 '));
    await ui.run(`document.getElementById('find-close').click()`);
    await until('no colours', async () => (await p.run(`CSS.highlights.size`)) === 0);
    // Also while the page is still loading.
    await ui.call('nav.go', site + 'yavas');
    const slow = await page(site + 'yavas');
    await until('the text', () => slow.run(`document.readyState === 'interactive' && document.body.innerText.includes('elma')`));
    await ui.call('action', 'ui.find');
    await type('cilek elma');
    await is('cilek 2,elma 1 1/3');
    await ui.run(`document.getElementById('find-multi').click(); document.getElementById('find-close').click()`);
    await ui.call('action', 'tab.close');
  },
  'tabs from the keyboard': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site + 'k1');
    await ui.call('nav.goNewTab', site + 'k2');
    const active = () => ui.run(`document.querySelector('.tab.active').title`);
    const key = k => ui.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true, cancelable: true }))`);
    const count = () => ui.run(`document.querySelectorAll('.tab').length`);
    await until('both tabs', async () => (await ui.run(`document.querySelector('.tab.active')?.previousElementSibling?.className ?? ''`)).includes('tab'));
    const n = await count();
    const last = await ui.run(`document.querySelector('.tab.active').dataset.id`);
    await ui.run(`document.querySelector('.tab.active').focus()`);
    await key('ArrowLeft');
    await key('Enter');
    await until('the tab before', async () => (await ui.run(`document.querySelector('.tab.active').dataset.id`)) !== last);
    await key('Delete');
    await until('one less', async () => (await count()) === n - 1);
    assert.ok(await active());
    await ui.call('tabs.close', Number(last));
    await until('two less', async () => (await count()) === n - 2);
  },
  'the command bar finds every tool': async () => {
    const ui = await page(UI);
    await ui.call('action', 'ui.command');
    const find = async (text, want) => {
      await ui.run(`(() => { const i = document.querySelector('#cmdbar input'); i.value = '${text}'; i.dispatchEvent(new Event('input')); })()`);
      await until(want, () => ui.run(`[...document.querySelectorAll('#cmdbar .crow .t')].some(t => t.textContent === '${want}')`));
    };
    await find('sinema', 'Sinema modu');
    await find('kapatılan pencere', 'Kapatılan pencereyi geri aç');
    await ui.run(`document.querySelector('#cmdbar input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  },
  'a mail link opens the mail service': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', site + 'posta');
    const p = await page(site + 'posta');
    await until('the link', () => p.run(`!!document.getElementById('mail')`));
    p.run(`document.getElementById('mail').click()`).catch(() => {});
    await until('Gmail', async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).some(x => /^https:\/\/(mail|accounts)\.google\.com/.test(x.url) || /mail\.google/.test(x.url)));
    await ui.call('action', 'tab.close');
    await ui.call('action', 'tab.close');
  },
  'own proxy: pages go through it, a wrong address lets nothing out': async () => {
    const ui = await page(UI);
    const s = await page('zelvo://settings');
    const seen = [];
    const proxy = http.createServer((q, r) => { seen.push(q.url); r.setHeader('content-type', 'text/html'); r.end('<title>proxy</title><p>vekilden</p>'); });
    await new Promise(r => proxy.listen(0, '127.0.0.1', r));
    try {
      await s.call('settings.set', 'privacy.proxyServer', '127.0.0.1:' + proxy.address().port);
      await s.call('settings.set', 'privacy.proxyMode', 'own');
      await ui.call('nav.goNewTab', 'http://ornek.test/vekil');
      await until('the proxy', () => seen.includes('http://ornek.test/vekil'));
      await ui.call('action', 'tab.close');
      await s.call('settings.set', 'privacy.proxyServer', 'yanlis');
      const n = seen.length;
      await ui.call('nav.goNewTab', 'http://ornek.test/kacak');
      await page('zelvo://error/');
      assert.equal(seen.length, n);
      await ui.call('action', 'tab.close');
    } finally {
      await s.call('settings.set', 'privacy.proxyMode', 'system');
      proxy.closeAllConnections();
      proxy.close();
    }
  },
  'taskbar menu: new tab and private tab': async () => {
    const ui = await page(UI);
    const n = await ui.run(`document.querySelectorAll('.tab').length`);
    await again('--new-tab');
    await until('one more tab', async () => (await ui.run(`document.querySelectorAll('.tab').length`)) === n + 1);
    await again('--private');
    await until('a private tab', () => ui.run(`!!document.querySelector('.tab.private.active')`));
    await ui.call('action', 'tab.close');
    await ui.call('action', 'tab.close');
  },
  'a site as an app: shortcut, icon, own window, starts alone': async () => {
    const ui = await page(UI);
    const s = await page('zelvo://settings');
    await ui.call('nav.goNewTab', site + 'kur');
    const p = await page(site + 'kur');
    await until('the page', () => p.run(`document.readyState === 'complete'`));
    await ui.call('action', 'page.install');
    const [a] = await until('the app', async () => (await s.call('apps.list')).length && s.call('apps.list'));
    assert.deepEqual([a.name, a.url], ['Deneme: Uyg', site + 'baslangic']);
    assert.ok(fs.existsSync(path.join(dir, 'apps', 'Deneme Uyg.lnk')));
    const ico = fs.readFileSync(path.join(dir, 'apps', a.id + '.ico'));
    assert.equal(ico.subarray(22, 30).toString('latin1'), '\x89PNG\r\n\x1a\n');
    await again('--zelvo-app=' + a.id);
    const w = await page(site + 'baslangic');
    await until('the app page', () => w.run(`document.body.innerText.includes('merhaba')`));
    assert.equal(await w.run('typeof process + typeof require + typeof zelvo'), 'undefinedundefinedundefined');
    assert.equal((await targets()).filter(t => t.url === site + 'baslangic').length, 1);
    await ui.call('action', 'tab.close');

    // Started alone there is no browser window; a normal start then opens one.
    await stop();
    await start('--zelvo-app=' + a.id);
    await page(site + 'baslangic');
    assert.equal((await targets()).some(t => t.url.includes(UI)), false);
    await again('zelvo://settings/');
    await page(UI);
    let s2 = await page('zelvo://settings');
    await until('settings', () => s2.run(`typeof zelvo === 'object' && !!document.querySelector('[data-row]')`));

    // With a start password the app window is no way around it.
    await s2.call('lock.setPassword', '', PASSWORD);
    await s2.call('settings.set', 'privacy.lockEnabled', true);
    await stop();
    await start('--zelvo-app=' + a.id);
    const ui3 = await page(UI);
    await until('the lock screen', () => ui3.run(`!document.getElementById('lockscreen').hidden`));
    assert.equal((await ui3.call('lock.unlock', PASSWORD)).ok, true);
    await until('a tab', () => ui3.run(`document.querySelectorAll('.tab').length`));
    await ui3.call('nav.goNewTab', 'zelvo://settings/');
    s2 = await page('zelvo://settings');
    await until('settings', () => s2.run(`typeof zelvo === 'object' && !!document.querySelector('[data-row]')`));
    assert.equal((await s2.call('lock.setPassword', PASSWORD, '')).ok, true);
    await s2.call('apps.remove', a.id);
    await until('the window to close', async () => !(await targets()).some(t => t.url === site + 'baslangic'));
    assert.deepEqual(await s2.call('apps.list'), []);
    assert.equal(fs.existsSync(path.join(dir, 'apps', 'Deneme Uyg.lnk')), false);
    await until('a tab', () => ui3.run(`document.querySelectorAll('.tab').length`));
  },
  'two-step codes: made in the vault, the key never shown': async () => {
    const ui = await page(UI);
    await ui.call('nav.goNewTab', 'zelvo://passwords/');
    const p = await page('zelvo://passwords');
    await until('the page', () => p.run(`!!document.getElementById('enter').textContent`));
    assert.equal(await p.call('vault.create', PASSWORD), true);
    const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    assert.equal(await p.call('vault.put', { site: 'ornek.com', username: 'ali', password: 'x1', totp: 'yanlis1' }), false);
    assert.equal(await p.call('vault.put', { site: 'ornek.com', username: 'ali', password: 'x1', totp: key }), true);
    const list = await p.call('vault.list');
    assert.equal(list[0].hasTotp, true);
    assert.ok(!JSON.stringify(list).includes(key));
    await until('a code on the page', () => p.run(`/^\\d{3} \\d{3}/.test(document.querySelector('.otp')?.textContent ?? '')`));
    // Editing something else keeps the key.
    await p.call('vault.put', { id: list[0].id, site: 'ornek.com', username: 'veli' });
    assert.match((await p.call('vault.code', list[0].id)).code, /^\d{6}$/);
    await p.call('vault.lock');
    assert.equal(await p.call('vault.code', list[0].id), null);
    assert.ok(!fs.readFileSync(path.join(dir, 'vault.json'), 'utf8').includes(key));
    await ui.call('action', 'tab.close');
  },
  'PDF tools: merge with ranges and turning, split': async () => {
    const make = async (n, w) => {
      const d = await PDFDocument.create();
      for (let i = 0; i < n; i++) d.addPage([w + i, 300]);
      return Buffer.from(await d.save()).toString('base64');
    };
    const ui = await page(UI);
    await ui.call('nav.goNewTab', 'zelvo://pdftools/');
    const p = await page('zelvo://pdftools');
    await until('the page', () => p.run(`!!document.getElementById('pick').textContent`));
    const add = (name, b64) => p.run(`(() => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0))], '${name}')); document.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); })()`);
    const rows = n => until(n + ' files', async () => (await p.run(`document.querySelectorAll('.f').length`)) === n);
    await add('a.pdf', await make(3, 100));
    await rows(1);
    await add('b.pdf', await make(2, 200));
    await rows(2);
    await add('bozuk.pdf', Buffer.from('merhaba').toString('base64'));
    await until('the refusal', () => p.run(`document.getElementById('msg').textContent.includes('bozuk.pdf')`));
    await p.run(`(() => { const i = document.querySelector('[data-range]'); i.value = '3, 1'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await p.run(`document.querySelectorAll('[data-a="turn"]')[1].click()`);
    await p.run(`document.getElementById('merge').click()`);
    const file = path.join(dir, 'Birleştirilmiş.pdf');
    await until('the merged file', () => p.run(`document.getElementById('msg').textContent.startsWith('Kaydedildi: 4')`));
    const out = (await PDFDocument.load(fs.readFileSync(file))).getPages();
    assert.deepEqual(out.map(x => [x.getWidth(), x.getRotation().angle]), [[102, 0], [100, 0], [200, 90], [201, 90]]);
    await p.run(`document.getElementById('split').click()`);
    await until('four files', () => p.run(`document.getElementById('msg').textContent.startsWith('4 dosya')`));
    assert.equal(fs.readdirSync(dir).filter(x => / - sayfa \d\.pdf$/.test(x)).length, 4);
    await ui.call('action', 'tab.close');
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
  'encrypted data: unreadable on disk, back after the password': async () => {
    const s = await page('zelvo://settings');
    const file = f => fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal((await s.call('lock.encrypt', 'yanlis')).ok, false);
    const r = await s.call('lock.encrypt', PASSWORD);
    assert.match(r.code, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    for (const f of ['history.json', 'bookmarks.json', 'settings.json']) {
      assert.ok(file(f).startsWith('{"zelvo":"sealed"'), f + ' is sealed');
      assert.ok(!file(f).includes('127.0.0.1'), f + ' shows no address');
    }
    await stop();
    await start();
    const gate = await page('gate.html');
    await until('the password box', () => gate.run(`!!document.getElementById('go').textContent`));
    assert.equal((await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).some(p => p.url.includes(UI)), false);
    assert.equal(await gate.run(`gate.open('yanlis').then(x => x.ok)`), false);
    await gate.run(`(() => { document.getElementById('pw').value = '${PASSWORD}'; document.getElementById('open').requestSubmit(); })()`);
    const ui = await page(UI);
    await until('a tab', () => ui.run(`document.querySelectorAll('.tab').length`));
    assert.equal(await ui.run(`document.getElementById('lockscreen').hidden`), true);
    const nt = await page('zelvo://newtab');
    assert.ok((await nt.call('history.list', '', 0, 0)).some(e => e.url === site));
    assert.equal(await ui.call('bookmarks.isBookmarked', site), true);
    assert.equal((await nt.call('settings.all'))['privacy.lockEnabled'], true);

    // The recovery code opens it too and takes password and encryption off.
    await stop();
    await start();
    const again = await page('gate.html');
    await until('the code box', () => again.run(`!!document.getElementById('rgo').textContent`));
    assert.equal(await again.run(`gate.recover('AAAA-AAAA-AAAA-AAAA').then(x => x.ok)`), false);
    again.run(`void gate.recover('${r.code.toLowerCase()}')`).catch(() => {});
    const ui2 = await page(UI);
    await until('a tab', () => ui2.run(`document.querySelectorAll('.tab').length`));
    const nt2 = await page('zelvo://newtab');
    await until('plain files', () => !file('history.json').includes('"sealed"') && file('history.json').includes('127.0.0.1'));
    const st = await nt2.call('lock.status');
    assert.deepEqual([st.hasPassword, st.active, st.encrypted], [false, false, false]);
    assert.ok((await nt2.call('history.list', '', 0, 0)).some(e => e.url === site));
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
