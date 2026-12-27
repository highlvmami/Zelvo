// Command bar (C4) and lock screen (D5) overlays for the window UI.
import { ACTION_LABELS } from '../shared/actions';
import { icon } from '../shared/icons';
import type { Lang } from '../shared/settings';
import type { Suggestion } from '../shared/types';

interface UIBridge {
  invoke<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
}

interface CmdResult {
  tabs: { id: number; title: string; url: string; private: boolean }[];
  items: Suggestion[];
  pages: { url: string; title: string; snippet: string }[];
  settings: { key: string; label: string; category: string; on?: boolean }[];
  found: OwnHit[];
}

interface OwnHit { kind: 'bookmark' | 'history' | 'page' | 'note' | 'download' | 'reading'; title: string; sub: string; open: string }

interface Row {
  kind: 'note' | 'download' | 'reading' | 'bookmark' | 'history' | 'action' | 'tab' | 'url' | 'page' | 'setting' | 'search';
  icon: string;
  title: string;
  sub: string;
  run: (newTab: boolean) => void;
  /** F2: the state of an on/off setting; the row has a switch that stays open when used. */
  on?: boolean;
}

const COMMANDS: { id: string; icon: string; tr: string; en: string; keys?: string }[] = [
  { id: 'page.cite', icon: 'file', tr: 'Bu sayfadan kaynakça (APA)', en: 'Cite this page (APA)' },
  { id: 'page.install', icon: 'download', tr: 'Bu siteyi uygulama olarak kur', en: 'Install this site as an app' },
  { id: 'page.copyCode', icon: 'lock', tr: 'İki adımlı giriş kodunu kopyala', en: 'Copy the two-step code' },
  { id: 'open.pdftools', icon: 'file', tr: 'PDF birleştir, böl, döndür', en: 'Merge, split, rotate PDFs' },
  { id: 'open.cards', icon: 'file', tr: 'Bilgi kartları', en: 'Study cards' },
  { id: 'page.tableFilter', icon: 'filter', tr: 'Tabloda ara, sırala, süz', en: 'Search, sort and filter table' },
  { id: 'page.table', icon: 'download', tr: 'Tabloyu CSV olarak kaydet', en: 'Save table as CSV' },
  { id: 'open.shortcuts', icon: 'info', tr: 'Kısayol listesi (yazdır)', en: 'Shortcut list (print)' },
  { id: 'ui.share', icon: 'incognito', tr: 'Ekran paylaşımı modu', en: 'Screen sharing mode', keys: 'Ctrl+Shift+H' },
  { id: 'privacy.lastHour', icon: 'clock', tr: 'Son 1 saati sil', en: 'Wipe the last hour', keys: 'Ctrl+Shift+Delete' },
  { id: 'tab.new', icon: 'plus', tr: 'Yeni sekme', en: 'New tab', keys: 'Ctrl+T' },
  { id: 'tab.newPrivate', icon: 'incognito', tr: 'Yeni gizli sekme', en: 'New private tab', keys: 'Ctrl+Shift+N' },
  { id: 'tab.reopen', icon: 'reload', tr: 'Kapatılan sekmeyi yeniden aç', en: 'Reopen closed tab', keys: 'Ctrl+Shift+T' },
  { id: 'tab.duplicate', icon: 'tabs', tr: 'Sekmeyi çoğalt', en: 'Duplicate tab', keys: 'Ctrl+Shift+K' },
  { id: 'tab.close', icon: 'close', tr: 'Sekmeyi kapat', en: 'Close tab', keys: 'Ctrl+W' },
  { id: 'split.toggle', icon: 'tabs', tr: 'Bölünmüş ekranı aç/kapat', en: 'Toggle split view', keys: 'Ctrl+Shift+S' },
  { id: 'bookmark.toggle', icon: 'star', tr: 'Bu sayfayı yer imlerine ekle/çıkar', en: 'Bookmark this page', keys: 'Ctrl+D' },
  { id: 'ui.toggleBookmarksBar', icon: 'star', tr: 'Yer imleri çubuğunu göster/gizle', en: 'Toggle bookmarks bar', keys: 'Ctrl+Shift+B' },
  { id: 'ui.find', icon: 'search', tr: 'Sayfada bul', en: 'Find in page', keys: 'Ctrl+F' },
  { id: 'open.history', icon: 'clock', tr: 'Geçmiş', en: 'History', keys: 'Ctrl+H' },
  { id: 'open.bookmarks', icon: 'star', tr: 'Yer imleri', en: 'Bookmarks', keys: 'Ctrl+Shift+O' },
  { id: 'open.downloads', icon: 'download', tr: 'İndirmeler', en: 'Downloads', keys: 'Ctrl+J' },
  { id: 'open.settings', icon: 'menu', tr: 'Ayarlar', en: 'Settings', keys: 'Ctrl+,' },
  { id: 'app.report', icon: 'info', tr: 'Sorun bildir', en: 'Report a problem' },
  { id: 'open.about', icon: 'info', tr: 'Güncellemeleri denetle', en: 'Check for updates' },
  { id: 'zoom.in', icon: 'plus', tr: 'Yakınlaştır', en: 'Zoom in', keys: 'Ctrl+=' },
  { id: 'zoom.out', icon: 'search', tr: 'Uzaklaştır', en: 'Zoom out', keys: 'Ctrl+-' },
  { id: 'zoom.reset', icon: 'search', tr: 'Yakınlaştırmayı sıfırla', en: 'Reset zoom', keys: 'Ctrl+0' },
  { id: 'page.print', icon: 'file', tr: 'Yazdır', en: 'Print', keys: 'Ctrl+P' },
  { id: 'page.save', icon: 'download', tr: 'Sayfayı kaydet', en: 'Save page', keys: 'Ctrl+S' },
  { id: 'nav.hardReload', icon: 'reload', tr: 'Önbelleği atlayarak yenile', en: 'Hard reload', keys: 'Ctrl+Shift+R' },
  { id: 'app.fullscreen', icon: 'tabs', tr: 'Tam ekran', en: 'Full screen', keys: 'F11' },
  { id: 'adblock.toggleSite', icon: 'shield', tr: 'Bu sitede engelleyiciyi aç/kapat', en: 'Toggle blocker on this site' },
  { id: 'app.lock', icon: 'lock', tr: 'Zelvo\'yu kilitle', en: 'Lock Zelvo', keys: 'Ctrl+Shift+L' },
  { id: 'app.quit', icon: 'close', tr: 'Çıkış', en: 'Exit', keys: 'Ctrl+Shift+Q' },
];

/** Actions that make no sense out of a list. */
const NOT_LISTED = new Set(['ui.command', 'ui.focusAddress', 'ui.nextPane', 'ui.prevPane', 'tab.next', 'tab.prev', 'nav.back', 'nav.forward', 'nav.reload', 'nav.home']);
const listed = new Set(COMMANDS.map(c => c.id));
/** With the ones above, everything the menu, a shortcut or a gesture can do. Shown only when searched for. */
const ALL_COMMANDS = [...COMMANDS, ...Object.entries(ACTION_LABELS).filter(([id]) => !listed.has(id) && !NOT_LISTED.has(id)).map(([id, [tr, en]]) => ({ id, icon: 'menu', tr, en, keys: undefined }))];

function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function fold(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
}

export function setupOverlays(api: UIBridge, getLang: () => Lang, freeze: () => void, unfreeze: () => void): { openCommand: (mode?: string) => void; setLocked: (on: boolean) => void } {
  // ---------------------------------------------------------------- command bar
  const root = document.getElementById('cmdbar')!;
  const input = root.querySelector<HTMLInputElement>('input')!;
  const list = root.querySelector<HTMLElement>('.list')!;
  root.querySelector('.ic-k')!.innerHTML = icon('search', 18);
  // B1: where to look. Tab moves to the next one.
  const SCOPES: [string, string, string][] = [['', 'Her yer', 'Everywhere'], ['tab', 'Sekmeler', 'Tabs'], ['bookmark', 'Yer imleri', 'Bookmarks'], ['history', 'Geçmiş', 'History'], ['page', 'Sayfa içi', 'Page text'], ['note', 'Notlar', 'Notes'], ['download', 'İndirilenler', 'Downloads'], ['reading', 'Okuma listesi', 'Reading list']];
  const OWN_ICONS: Record<OwnHit['kind'], string> = { bookmark: 'star', history: 'clock', page: 'file', note: 'note', download: 'download', reading: 'marker' };
  let scope = '';
  const scopes = document.createElement('div');
  scopes.className = 'scopes';
  list.before(scopes);
  const drawScopes = () => {
    scopes.innerHTML = SCOPES.map(s => `<button data-scope="${s[0]}" class="${s[0] === scope ? 'on' : ''}">${esc(s[getLang() === 'tr' ? 1 : 2])}</button>`).join('');
  };
  scopes.addEventListener('mousedown', e => {
    e.preventDefault();
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-scope]');
    if (b) setScope(b.dataset.scope!);
  });
  const setScope = (s: string) => {
    scope = s;
    drawScopes();
    update();
  };
  let rows: Row[] = [];
  let sel = 0;
  let seq = 0;
  let open = false;

  const close = () => {
    if (!open) return;
    open = false;
    root.hidden = true;
    unfreeze();
  };

  const draw = () => {
    if (!rows.length) {
      list.innerHTML = `<div class="empty">${getLang() === 'tr' ? 'Sonuç yok' : 'No results'}</div>`;
      return;
    }
    let lastKind = '';
    const tr = getLang() === 'tr';
    const heads: Record<Row['kind'], string> = {
      search: tr ? 'Ara' : 'Search', tab: tr ? 'Açık sekmeler' : 'Open tabs', action: tr ? 'Komutlar' : 'Commands',
      url: tr ? 'Yer imleri ve geçmiş' : 'Bookmarks and history', note: tr ? 'Notlar' : 'Notes', download: tr ? 'İndirilenler' : 'Downloads', reading: tr ? 'Okuma listesi' : 'Reading list',
      bookmark: tr ? 'Yer imleri' : 'Bookmarks', history: tr ? 'Geçmiş' : 'History', page: tr ? 'Sayfa içeriğinde' : 'In page content', setting: tr ? 'Ayarlar' : 'Settings',
    };
    list.innerHTML = rows.map((r, i) => {
      const head = r.kind !== lastKind ? `<div class="head">${esc(heads[r.kind])}</div>` : '';
      lastKind = r.kind;
      return `${head}<div class="crow${i === sel ? ' sel' : ''}" data-i="${i}">${icon(r.icon)}<div class="txt"><div class="t">${esc(r.title)}</div>${r.sub ? `<div class="s">${esc(r.sub)}</div>` : ''}</div>${r.on === undefined ? '' : `<button class="sw${r.on ? ' on' : ''}" data-toggle="${i}" role="switch" aria-checked="${r.on}" title="${tr ? 'Aç/kapat' : 'Turn on/off'}">${r.on ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}</button>`}</div>`;
    }).join('');
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };

  let onlyTabs = false;
  const update = async () => {
    const q = input.value.trim();
    const my = ++seq;
    const lang = getLang();
    const res = await api.invoke<CmdResult>('command.search', q, onlyTabs, scope);
    if (my !== seq || !res) return;
    const fq = fold(q);
    const out: Row[] = [];
    if (q && !onlyTabs && !scope) {
      out.push({ kind: 'search', icon: 'search', title: q, sub: lang === 'tr' ? 'Google\'da ara veya adrese git' : 'Search Google or go to address', run: nt => api.invoke(nt ? 'nav.goNewTab' : 'nav.go', q) });
    }
    for (const t of res.tabs) {
      out.push({ kind: 'tab', icon: t.private ? 'incognito' : 'tabs', title: t.title || t.url, sub: t.url, run: () => api.invoke('tabs.activate', t.id) });
    }
    const cmds = onlyTabs || scope ? [] : q ? ALL_COMMANDS.filter(c => fq.split(/\s+/).every(w => fold(c[lang]).includes(w)) || c.id.includes(fq)).slice(0, 8) : COMMANDS;
    for (const c of cmds) out.push({ kind: 'action', icon: c.icon, title: c[lang], sub: c.keys ?? '', run: () => api.invoke('action', c.id, true) });
    for (const it of res.items) {
      out.push({ kind: 'url', icon: it.type === 'bookmark' ? 'star' : 'clock', title: it.title, sub: it.url, run: nt => api.invoke('nav.open', it.url, nt) });
    }
    for (const p of res.pages) {
      out.push({ kind: 'page', icon: 'file', title: p.title, sub: p.snippet, run: nt => api.invoke('nav.open', p.url, nt) });
    }
    for (const f of res.found) {
      out.push({ kind: f.kind, icon: OWN_ICONS[f.kind], title: f.title, sub: f.sub, run: nt => f.kind !== 'download' ? api.invoke('nav.open', f.open, nt || f.kind === 'note') : f.open ? api.invoke('downloads.open', f.open) : api.invoke('action', 'open.downloads') });
    }
    for (const s of res.settings) {
      out.push({ kind: 'setting', icon: 'menu', title: s.label, sub: s.key, on: s.on, run: () => api.invoke('nav.open', `zelvo://settings/#${s.category}/${encodeURIComponent(s.key)}`, true) });
    }
    rows = out;
    sel = 0;
    draw();
  };

  const runRow = (i: number, newTab: boolean) => {
    const r = rows[i];
    if (!r) return;
    close();
    r.run(newTab);
  };

  input.addEventListener('input', update);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(rows.length - 1, sel + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); runRow(sel, e.ctrlKey || e.altKey); }
    else if (e.key === 'Tab' && !onlyTabs) {
      e.preventDefault();
      const i = SCOPES.findIndex(s => s[0] === scope);
      setScope(SCOPES[(i + (e.shiftKey ? SCOPES.length - 1 : 1)) % SCOPES.length][0]);
    }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'k' && e.ctrlKey) { e.preventDefault(); close(); }
  });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 100));
  list.addEventListener('mousedown', e => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.crow');
    if (!row) return;
    e.preventDefault();
    const sw = (e.target as HTMLElement).closest<HTMLElement>('[data-toggle]');
    if (sw) {
      const r = rows[Number(sw.dataset.toggle)];
      r.on = !r.on;
      api.invoke('settings.set', r.sub, r.on);
      return draw();
    }
    runRow(Number(row.dataset.i), e.ctrlKey || e.button === 1);
  });
  root.addEventListener('mousedown', e => {
    if (e.target === root) close();
  });

  const openCommand = (mode?: string) => {
    onlyTabs = mode === 'tabs';
    scope = '';
    scopes.hidden = onlyTabs;
    drawScopes();
    if (open) {
      update();
      input.select();
      return;
    }
    open = true;
    freeze();
    root.hidden = false;
    input.value = '';
    input.placeholder = onlyTabs ? (getLang() === 'tr' ? 'Açık sekmelerde ara…' : 'Search open tabs…') : getLang() === 'tr' ? 'Her yerde ara: sekme, yer imi, geçmiş, not, indirilen, ayar, komut…' : 'Search everywhere: tabs, bookmarks, history, notes, downloads, settings, commands…';
    input.focus();
    update();
  };

  // ---------------------------------------------------------------- lock screen
  const lockEl = document.getElementById('lockscreen')!;
  const form = lockEl.querySelector('form')!;
  const pw = lockEl.querySelector<HTMLInputElement>('input')!;
  const msg = lockEl.querySelector<HTMLElement>('.msg')!;
  lockEl.querySelector('.logo')!.innerHTML = icon('lock', 34);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const tr = getLang() === 'tr';
    const r = await api.invoke<{ ok: boolean; wait?: number }>('lock.unlock', pw.value);
    pw.value = '';
    if (r?.ok) return;
    msg.textContent = r?.wait ? (tr ? `Çok fazla deneme. ${r.wait} sn bekleyin.` : `Too many attempts. Wait ${r.wait} s.`) : (tr ? 'Şifre yanlış.' : 'Wrong password.');
    lockEl.classList.remove('shake');
    void lockEl.offsetWidth;
    lockEl.classList.add('shake');
  });

  // Forgotten password: the recovery code, or erasing the profile.
  const forgot = lockEl.querySelector<HTMLButtonElement>('#lock-forgot')!;
  const help = lockEl.querySelector<HTMLElement>('#lock-help')!;
  const codeForm = lockEl.querySelector<HTMLFormElement>('#lock-code')!;
  const codeInput = codeForm.querySelector('input')!;
  forgot.addEventListener('click', async () => {
    help.hidden = !help.hidden;
    if (help.hidden) return;
    const tr = getLang() === 'tr';
    const has = await api.invoke<boolean>('lock.hasCode');
    codeForm.hidden = !has;
    lockEl.querySelector('#lock-help-text')!.textContent = has
      ? (tr ? 'Şifreyi belirlerken gösterilen kurtarma kodunu yaz; şifre kaldırılır, verilerin kalır.' : 'Enter the recovery code shown when you set the password; the password is removed and your data stays.')
      : (tr ? 'Bu şifre için kurtarma kodu yok. Girebilmek için Zelvo sıfırlanmalı.' : 'This password has no recovery code. To get in, Zelvo has to be reset.');
    if (has) codeInput.focus();
  });
  codeForm.addEventListener('submit', async e => {
    e.preventDefault();
    const tr = getLang() === 'tr';
    const r = await api.invoke<{ ok: boolean; wait?: number }>('lock.recover', codeInput.value);
    codeInput.value = '';
    if (r?.ok) return;
    msg.textContent = r?.wait ? (tr ? `Çok fazla deneme. ${r.wait} sn bekleyin.` : `Too many attempts. Wait ${r.wait} s.`) : (tr ? 'Kurtarma kodu yanlış.' : 'Wrong recovery code.');
  });
  lockEl.querySelector('#lock-wipe')!.addEventListener('click', () => api.invoke('lock.wipe'));

  const setLocked = (on: boolean) => {
    document.body.classList.toggle('locked', on);
    lockEl.hidden = !on;
    const tr = getLang() === 'tr';
    lockEl.querySelector('h1')!.textContent = tr ? 'Zelvo kilitli' : 'Zelvo is locked';
    pw.placeholder = tr ? 'Şifre' : 'Password';
    lockEl.querySelector('button')!.textContent = tr ? 'Kilidi aç' : 'Unlock';
    msg.textContent = '';
    help.hidden = true;
    forgot.textContent = tr ? 'Şifremi unuttum' : 'Forgot password';
    codeForm.querySelector('button')!.textContent = tr ? 'Şifreyi kaldır' : 'Remove password';
    lockEl.querySelector('#lock-wipe')!.textContent = tr ? "Zelvo'yu sıfırla (her şeyi sil)" : 'Reset Zelvo (erase everything)';
    if (on) {
      close();
      setTimeout(() => pw.focus(), 50);
    }
  };

  return { openCommand, setLocked };
}
