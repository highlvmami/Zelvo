import { parseSets, saveSet, removeSet, SET_KEYS } from '../shared/search';
import { api, boot, onSettings, onEvent, settings, lang, L, esc, $ } from './common';
import { applyBackground } from '../shared/background';
import { icon } from '../shared/icons';
import { PRESETS } from '../shared/presets';
import { CATEGORIES, SETTINGS, SETTING_GROUPS, DETAIL_KEYS, searchSettings, type CategoryId, type SettingDef } from '../shared/settings';
import type { UpdateStatus } from '../shared/types';

interface Img { id: string; url: string }

const main = $('#main');
const qInput = $<HTMLInputElement>('#q');
$('.sicon').innerHTML = icon('search');

let builtin: Img[] = [];
let custom: Img[] = [];
let update: UpdateStatus = { state: 'idle' };
let info: Record<string, string | boolean> = {};
let activeCat: CategoryId = (location.hash.slice(1).split('/')[0] as CategoryId) || 'general';
let focusKey = decodeURIComponent(location.hash.split('/')[1] ?? '');
interface Perm { origin: string; permission: string; allow: boolean }
let perms: Perm[] = [];
let lockInfo = { hasPassword: false, active: false, encrypted: false };
let adStats = { ads: 0, trackers: 0, updated: 0 };
let pageCount = 0;
let lockMsg = '';
/** Shown once, right after the password is set. */
let lockCode = '';
let encMsg = '';
let lockedSites: string[] = [];
let siteMsg = '';

async function loadPrivacy(): Promise<void> {
  [perms, lockInfo, adStats, pageCount] = await Promise.all([
    api.invoke<Perm[]>('permissions.list'), api.invoke<typeof lockInfo>('lock.status'),
    api.invoke<typeof adStats>('adblock.stats'), api.invoke<number>('fulltext.count'),
  ]);
  lockedSites = await api.invoke<string[]>('sitelock.list');
}

// ---- data & profiles (H1, H2, L1) ----
interface Source { id: string; browser: string; profile: string; name: string; hasBookmarks: boolean; hasHistory: boolean }
interface Prof { id: string; name: string; color: string }
let sources: Source[] = [];
let backupFiles: { file: string; tr: string; en: string; default: boolean }[] = [];
let profs: { list: Prof[]; current: string } = { list: [], current: 'default' };
let dataMsg: Record<string, string> = {};

async function loadData(): Promise<void> {
  [sources, backupFiles, profs] = await Promise.all([api.invoke<Source[]>('import.sources'), api.invoke<typeof backupFiles>('backup.files'), api.invoke<typeof profs>('profiles.list')]);
}

function dataWidgets(): string {
  const tr = lang === 'tr';
  const msg = (k: string) => (dataMsg[k] ? `<span class="msg">${esc(dataMsg[k])}</span>` : '');
  const prof = `<div class="row col"><div class="lbl"><div>${tr ? 'Profiller' : 'Profiles'}</div><div class="d">${tr ? 'Her profilin geçmişi, yer imleri, çerezleri ve ayarları ayrıdır. Profiller kendi pencerelerinde aynı anda açılabilir.' : 'Each profile has its own history, bookmarks, cookies and settings. Profiles open side by side in their own windows.'}</div></div>
    <div class="perms">${profs.list.map(p => `<div class="perm prof"><span class="dot" style="background:${esc(p.color)}"></span><input class="pname" data-pid="${esc(p.id)}" value="${esc(p.name)}" maxlength="40" />${p.id === profs.current ? `<span class="ok">${tr ? 'Bu pencere' : 'This window'}</span>` : `<button class="btn" data-act="prof-open" data-id="${esc(p.id)}">${tr ? 'Aç' : 'Open'}</button>`}${p.id === 'default' || p.id === profs.current ? '<span></span>' : `<button class="btn ghost" data-act="prof-rm" data-id="${esc(p.id)}">${icon('trash', 14)}</button>`}</div>`).join('')}</div>
    <form class="lockform" data-form="prof"><input name="name" placeholder="${tr ? 'Yeni profil adı' : 'New profile name'}" maxlength="40" /><button class="btn primary">${tr ? 'Profil oluştur' : 'Create profile'}</button></form></div>`;
  const srcRows = sources.length ? sources.map(s => `<div class="perm"><span class="o">${esc(s.browser)} · ${esc(s.name)}</span><label class="chk"><input type="checkbox" data-imp="bookmarks" data-id="${esc(s.id)}" ${s.hasBookmarks ? 'checked' : 'disabled'} /> ${tr ? 'Yer imleri' : 'Bookmarks'}</label><label class="chk"><input type="checkbox" data-imp="history" data-id="${esc(s.id)}" ${s.hasHistory ? 'checked' : 'disabled'} /> ${tr ? 'Geçmiş' : 'History'}</label><button class="btn" data-act="imp-run" data-id="${esc(s.id)}">${tr ? 'Aktar' : 'Import'}</button></div>`).join('')
    : `<div class="d">${tr ? 'Bu bilgisayarda Chrome, Edge, Brave, Vivaldi veya Chromium verisi bulunamadı.' : 'No Chrome, Edge, Brave, Vivaldi or Chromium data was found on this PC.'}</div>`;
  const imp = `<div class="row col"><div class="lbl"><div>${tr ? 'Başka tarayıcıdan aktar' : 'Import from another browser'}</div><div class="d">${tr ? 'Yer imleri ve son bir yılın geçmişi bilgisayardaki dosyalardan okunur. Şifreler ve çerezler aktarılmaz. Yer imleri tarayıcı adını taşıyan bir klasöre eklenir.' : 'Bookmarks and the last year of history are read from files on this PC. Passwords and cookies are not imported. Bookmarks go into a folder named after the browser.'}</div></div><div class="perms">${srcRows}</div>${msg('imp')}</div>`;
  const html = `<div class="row"><div class="lbl"><div>${tr ? 'Yer imi dosyası (HTML)' : 'Bookmarks file (HTML)'}</div><div class="d">${tr ? 'Her tarayıcının dışa aktardığı standart biçim.' : 'The standard format every browser exports.'} ${msg('html')}</div></div><div class="ctl"><button class="btn" data-act="bm-import">${tr ? 'İçe aktar' : 'Import'}</button><button class="btn" data-act="bm-export">${tr ? 'Dışa aktar' : 'Export'}</button></div></div>`;
  const bk = `<div class="row col"><div class="lbl"><div>${tr ? 'Yedekle ve geri yükle' : 'Back up and restore'}</div><div class="d">${tr ? 'Seçtiğin verileri tek bir .zelvobackup dosyasına kaydeder. Kilit ekranı şifresi yedeğe girmez.' : 'Saves the data you pick into one .zelvobackup file. The lock screen password is never included.'}</div></div>
    <div class="chips">${backupFiles.map(f => `<label class="chk"><input type="checkbox" data-bk="${esc(f.file)}" ${f.default ? 'checked' : ''} /> ${esc(f[lang])}</label>`).join('')}</div>
    <div><button class="btn primary" data-act="bk-export">${tr ? 'Yedek al' : 'Back up'}</button> <button class="btn" data-act="bk-import">${tr ? 'Yedekten geri yükle' : 'Restore from backup'}</button> ${msg('bk')}</div></div>`;
  return prof + imp + html + bk;
}

// ---- shortcuts & gestures (H4) ----
let keyFilter = '';
function filterKeys(): void {
  const f = keyFilter.trim().toLocaleLowerCase();
  document.querySelectorAll<HTMLElement>('#key-rows .krow').forEach(r => (r.hidden = !!f && !r.textContent!.toLocaleLowerCase().includes(f)));
}
document.addEventListener('input', e => {
  const t = e.target as HTMLInputElement;
  if (t.id !== 'key-filter') return;
  keyFilter = t.value;
  filterKeys();
});
new MutationObserver(() => keyFilter && filterKeys()).observe(document.body, { childList: true, subtree: true });
interface KeymapData { shortcuts: Record<string, string[]>; defaults: Record<string, string[]>; gestures: Record<string, string>; defaultGestures: Record<string, string>; labels: Record<string, [string, string]> }
let km: KeymapData | null = null;
let recording = '';

async function loadKeymap(): Promise<void> {
  km = await api.invoke<KeymapData>('keymap.get');
}

const ARROWS: Record<string, string> = { U: '↑', D: '↓', L: '←', R: '→' };

function inputWidgets(): string {
  if (!km) return '';
  const tr = lang === 'tr';
  const label = (a: string) => km!.labels[a]?.[tr ? 0 : 1] ?? a;
  const opts = (sel: string) => `<option value="">${tr ? '— yok —' : '— none —'}</option>` + Object.keys(km!.labels).map(a => `<option value="${esc(a)}" ${a === sel ? 'selected' : ''}>${esc(label(a))}</option>`).join('');
  const codes = [...new Set([...Object.keys(km.defaultGestures), ...Object.keys(km.gestures)])];
  const gest = `<div class="row col"><div class="lbl"><div>${tr ? 'Hareketler' : 'Gestures'}</div><div class="d">${tr ? 'Sağ tuşu basılı tutup oklar yönünde çiz.' : 'Hold the right button and draw in the arrow directions.'}</div></div>
    <div class="keys">${codes.map(c => `<div class="krow"><span class="gest">${c.split('').map(x => ARROWS[x]).join(' ')}</span><select data-gest="${esc(c)}">${opts(km!.gestures[c] ?? '')}</select></div>`).join('')}</div></div>`;
  const rows = Object.keys(km.labels).map(a => {
    const keys = km!.shortcuts[a] ?? [];
    const changed = JSON.stringify(keys) !== JSON.stringify(km!.defaults[a] ?? []);
    const rec = recording === a;
    return `<div class="krow"><span>${esc(label(a))}</span><span class="kchips">${rec ? `<kbd class="rec">${tr ? 'Tuşlara bas… (Esc: iptal, Delete: kaldır)' : 'Press keys… (Esc: cancel, Delete: remove)'}</kbd>` : keys.length ? keys.map(k => `<kbd>${esc(k)}</kbd>`).join('') : `<span class="d">${tr ? 'atanmamış' : 'not set'}</span>`}</span>
      <span class="kact"><button class="btn ghost" data-act="key-rec" data-a="${esc(a)}">${tr ? 'Değiştir' : 'Change'}</button>${changed ? `<button class="btn ghost" data-act="key-reset" data-a="${esc(a)}" title="${tr ? 'Varsayılana dön' : 'Reset'}">${icon('refresh', 14)}</button>` : ''}</span></div>`;
  }).join('');
  const keys = `<div class="row col"><div class="lbl"><div>${tr ? 'Klavye kısayolları' : 'Keyboard shortcuts'}</div><div class="d">${tr ? 'Bir kısayol başka bir komutta kullanılıyorsa oradan kaldırılır. Ctrl+1…9 sekme seçimi sabittir.' : 'A shortcut already used by another command is moved here. Ctrl+1…9 tab selection is fixed.'}</div></div><input type="search" id="key-filter" placeholder="${tr ? 'Komut veya tuş ara' : 'Find a command or key'}" value="${esc(keyFilter)}" /><div class="keys" id="key-rows">${rows}</div>
    <div><button class="btn" data-act="key-resetall">${tr ? 'Tüm kısayolları ve hareketleri sıfırla' : 'Reset all shortcuts and gestures'}</button></div></div>`;
  return gest + keys;
}

// ---- per-site text and zoom (L6) ----
let sitePrefsList: { host: string; pref: { zoom?: number; font?: string; size?: number; css?: string } }[] = [];
const FONT_NAMES: Record<string, [string, string]> = { sans: ['Sade', 'Sans'], serif: ['Tırnaklı', 'Serif'], readable: ['Okunaklı', 'Readable'], mono: ['Eş aralıklı', 'Monospace'] };
function siteWidgets(): string {
  const tr = lang === 'tr';
  const rows = sitePrefsList.length ? sitePrefsList.map(({ host, pref }) => `<div class="perm"><span class="o">${esc(host)}</span><span>${[pref.zoom ? (tr ? 'Yakınlaştırma %' : 'Zoom ') + Math.round(pref.zoom * 100) + (tr ? '' : '%') : '', pref.font ? FONT_NAMES[pref.font]?.[tr ? 0 : 1] ?? '' : '', pref.size ? (tr ? 'yazı %' : 'text ') + pref.size + (tr ? '' : '%') : ''].filter(Boolean).map(esc).join(' · ')}</span><span></span><button class="btn ghost" data-act="site-rm" data-o="${esc(host)}">${icon('close', 14)}</button></div>`).join('')
    : `<div class="d">${tr ? 'Henüz site bazında ayar yok.' : 'No per-site settings yet.'}</div>`;
  return `<div class="row col"><div class="lbl"><div>${tr ? 'Site bazında ayarlar' : 'Per-site settings'}</div></div><div class="perms">${rows}</div></div>`;
}

let hiddenList: { host: string; selectors: string[] }[] = [];
function hiddenWidgets(): string {
  const tr = lang === 'tr';
  const rows = hiddenList.length ? hiddenList.map(h => `<div class="perm"><span class="o">${esc(h.host)}</span><span>${h.selectors.length} ${tr ? 'öğe' : 'elements'}</span><span></span><button class="btn ghost" data-act="hidden-rm" data-o="${esc(h.host)}" title="${tr ? 'Yeniden göster' : 'Show again'}">${icon('close', 14)}</button></div>`).join('')
    : `<div class="d">${tr ? 'Gizlenen öğe yok. Bir sayfada sağ tık → “Bu sitede öğe gizle…”.' : 'Nothing hidden. Right-click a page → “Hide an element on this site…”.'}</div>`;
  return `<div class="row col"><div class="lbl"><div>${tr ? 'Gizlenen öğeler' : 'Hidden elements'}</div></div><div class="perms">${rows}</div></div>`;
}

interface Ext { id: string; name: string; version: string; description: string; matches: string[]; js: string[]; enabled: boolean }
let exts: Ext[] = [];
let extMsg = '';
function extWidgets(): string {
  const tr = lang === 'tr';
  const rows = exts.length ? exts.map(e => `<div class="perm"><span class="o" title="${esc(e.matches.join('\n'))}"><b>${esc(e.name)}</b> ${esc(e.version)}<br><span class="d">${esc(e.description || e.matches.join(', '))}</span></span><span>${e.js.length ? (tr ? 'betik + stil' : 'script + style') : (tr ? 'yalnız stil' : 'style only')}</span><label class="chk"><input type="checkbox" data-ext="${esc(e.id)}" ${e.enabled ? 'checked' : ''}/> ${tr ? 'Açık' : 'On'}</label><button class="btn ghost" data-act="ext-rm" data-o="${esc(e.id)}">${icon('trash', 14)}</button></div>`).join('')
    : `<div class="d">${tr ? 'Kurulu eklenti yok.' : 'No extensions installed.'}</div>`;
  return `<div class="row col"><div class="lbl"><div>${tr ? 'Zelvo eklentileri' : 'Zelvo extensions'}</div><div class="d">${tr ? 'İçinde zelvo-extension.json olan bir klasörden kurulur ve yalnızca orada yazan sitelerde çalışır. Chrome eklentileri desteklenmez. Gizli sekmelerde çalışmaz.' : 'Installed from a folder containing zelvo-extension.json; runs only on the sites listed there. Chrome extensions are not supported. Never runs in private tabs.'}</div></div><div class="perms">${rows}</div><div><button class="btn" data-act="ext-add">${tr ? 'Klasörden kur…' : 'Install from folder…'}</button> <span class="msg">${esc(extMsg)}</span></div></div>`;
}

let isDefault = false;
function defaultWidgets(): string {
  const tr = lang === 'tr';
  return `<div class="row"><div class="lbl"><div>${tr ? 'Varsayılan tarayıcı' : 'Default browser'}</div><div class="d">${isDefault ? (tr ? 'Zelvo varsayılan tarayıcın.' : 'Zelvo is your default browser.') : (tr ? 'Windows ayar sayfası açılır; son tıklamayı orada sen yaparsın.' : 'Opens the Windows settings page; you make the final click there.')}</div></div><div class="ctl">${isDefault ? '' : `<button class="btn" data-act="make-default">${tr ? 'Varsayılan yap' : 'Make default'}</button>`}</div></div>`;
}

function advancedWidgets(): string {
  const tr = lang === 'tr';
  return `<div class="row"><div class="lbl"><div>${tr ? 'Hata günlüğü' : 'Error log'}</div><div class="d">${tr ? 'Çökmeler ve beklenmeyen hatalar yalnızca bu bilgisayardaki bir dosyaya yazılır; hiçbir yere gönderilmez. Sorun bildirirken ekleyebilirsin.' : 'Crashes and unexpected errors are written only to a file on this PC and never sent anywhere. Attach it when reporting a problem.'}</div></div><div class="ctl"><button class="btn" data-act="logs-open">${icon('folder')} ${tr ? 'Klasörü aç' : 'Open folder'}</button> <button class="btn" data-act="logs-export">${tr ? 'Tek dosya olarak kaydet' : 'Save as one file'}</button></div></div><div class="row"><div class="lbl"><div>${tr ? 'Sorun bildir' : 'Report a problem'}</div><div class="d">${tr ? 'Sürüm bilgisi yazılmış bir GitHub formu açılır. Göndermeden önce sen okur ve düzenlersin; GitHub hesabı gerekir.' : 'Opens a GitHub form with the version filled in. You read and edit it before sending; a GitHub account is needed.'}</div></div><div class="ctl"><button class="btn" data-act="report">${tr ? 'Formu aç' : 'Open the form'}</button></div></div>`;
}

const PERM_NAMES: Record<string, [string, string]> = {
  media: ['Kamera / mikrofon', 'Camera / microphone'], geolocation: ['Konum', 'Location'], notifications: ['Bildirimler', 'Notifications'],
  'clipboard-read': ['Pano', 'Clipboard'], midi: ['MIDI', 'MIDI'], midiSysex: ['MIDI', 'MIDI'], 'display-capture': ['Ekran paylaşımı', 'Screen sharing'], 'idle-detection': ['Boşta algılama', 'Idle detection'],
};

let cookies: { domain: string; n: number }[] = [];

const presetWidgets = () => `<div class="row col"><div class="lbl"><div>${lang === 'tr' ? 'Hazır temalar' : 'Theme presets'}</div></div><div style="display:flex;gap:8px;flex-wrap:wrap">${PRESETS.map((p, i) => `<button class="btn" data-act="preset" data-o="${i}"><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${p[3]};margin-right:6px"></span>${lang === 'tr' ? p[0] : p[1]}</button>`).join('')}</div></div>`;

function setWidgets(): string {
  const tr = lang === 'tr';
  const rows = parseSets(settings['search.sets']).map(x => `<div class="row"><div class="lbl"><div>${esc(x.name)}</div></div><div><button class="btn" data-act="set-apply" data-o="${esc(x.name)}">${tr ? 'Uygula' : 'Apply'}</button> <button class="btn ghost danger" data-act="set-rm" data-o="${esc(x.name)}">${tr ? 'Sil' : 'Delete'}</button></div></div>`).join('');
  return `<div class="row"><div class="lbl"><div>${tr ? 'Filtre setleri' : 'Filter sets'}</div><div class="d">${tr ? 'Yukarıdaki filtreleri bir adla kaydet; adres çubuğundaki filtre menüsünden tek tıkla uygula.' : 'Save the filters above under a name and apply them from the filter menu.'}</div></div><div><input type="text" id="set-name" maxlength="40" placeholder="${tr ? 'Set adı' : 'Set name'}"/> <button class="btn" data-act="set-save">${tr ? 'Kaydet' : 'Save'}</button></div></div>${rows}`;
}

const MENU_GROUPS: [string, string, string][] = [
  ['link', 'Bağlantı komutları', 'Link commands'], ['image', 'Görsel komutları', 'Image commands'], ['search', 'Seçili metni Google\'da ara', 'Search selected text'],
  ['nav', 'Geri, ileri, yenile', 'Back, forward, reload'], ['save', 'Kaydet, yazdır, kaynak', 'Save, print, source'], ['shot', 'Ekran görüntüsü', 'Screenshot'],
  ['page', 'Sayfa araçları (okuma, QR, gizle, takip)', 'Page tools (reader, QR, hide, watch)'], ['board', 'Araştırma panosu', 'Research board'],
];

function menuWidgets(): string {
  const off = new Set(String(settings['menu.hidden'] || '').split(','));
  return `<div class="row col"><div class="lbl"><div>${lang === 'tr' ? 'Sağ tık menüsünde gösterilenler' : 'Shown in the right-click menu'}</div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${MENU_GROUPS.map(g => `<label><input type="checkbox" data-menu="${g[0]}" ${off.has(g[0]) ? '' : 'checked'}/> ${esc(lang === 'tr' ? g[1] : g[2])}</label>`).join('')}</div></div>`;
}

let cssHost = new URLSearchParams(location.search).get('css') ?? '';

function cssWidgets(): string {
  const tr = lang === 'tr';
  const saved = sitePrefsList.filter(x => x.pref.css);
  const current = sitePrefsList.find(x => x.host === cssHost.replace(/^www\./, ''))?.pref.css ?? '';
  return `<div class="row col"><div class="lbl"><div>${tr ? 'Siteye özel CSS' : 'Per-site CSS'}</div><div class="d">${tr ? 'Bir sitenin görünümünü kendi stil kurallarınla değiştir. Sayfayı yenileyince uygulanır. Boş kaydedersen silinir.' : 'Change how a site looks with your own style rules. Applied on reload. Saving an empty box removes it.'}</div></div>
    <input type="text" id="css-host" placeholder="youtube.com" value="${esc(cssHost)}"/><textarea id="css-text" rows="6" spellcheck="false" style="width:100%;font-family:Consolas,monospace" placeholder="body { background: #111 !important; }">${esc(current)}</textarea>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="css-save">${tr ? 'Kaydet' : 'Save'}</button>${saved.map(x => `<button class="btn" data-act="css-edit" data-o="${esc(x.host)}">${esc(x.host)}</button>`).join('')}</div></div>`;
}

/** The password form sits right under its switch, in the category and in search results alike. */
function passwordWidget(): string {
  const tr = lang === 'tr';
  const lk = `<div class="row col"><div class="lbl"><div>${tr ? 'Kilit ekranı şifresi' : 'Lock screen password'}</div><div class="d">${lockInfo.hasPassword ? (tr ? 'Şifre belirlendi. Değiştirmek için önce mevcut şifreyi girin; yeni şifreyi boş bırakırsanız kilit kaldırılır.' : 'A password is set. Enter the current one to change it; leave the new one empty to remove the lock.') : (tr ? 'Kilit ekranını kullanmak için bir şifre belirleyin (en az 4 karakter). Şifre değil, yalnızca tuzlanmış scrypt özeti saklanır.' : 'Set a password to use the lock screen (at least 4 characters). Only a salted scrypt hash is stored.')}</div></div>
    <form class="lockform" data-form="lock">${lockInfo.hasPassword ? `<input type="password" name="cur" placeholder="${tr ? 'Mevcut şifre' : 'Current password'}" autocomplete="off" />` : ''}<input type="password" name="next" placeholder="${tr ? 'Yeni şifre' : 'New password'}" autocomplete="off" /><input type="password" name="again" placeholder="${tr ? 'Yeni şifre (tekrar)' : 'Repeat new password'}" autocomplete="off" /><button class="btn primary">${tr ? 'Kaydet' : 'Save'}</button>${lockInfo.active ? `<button type="button" class="btn" data-act="lock-now">${tr ? 'Şimdi kilitle' : 'Lock now'}</button>` : ''}<span class="msg">${esc(lockMsg)}</span></form>${lockCode ? `<div class="d" style="margin-top:10px">${tr ? 'Kurtarma kodun (şifreni unutursan bununla kaldırırsın; bir yere yaz, bir daha gösterilmez):' : 'Your recovery code (removes the password if you forget it; write it down, it is not shown again):'}<br><code style="font:700 17px Consolas,monospace;user-select:all">${esc(lockCode)}</code></div>` : ''}</div>`;
  const enc = lockInfo.hasPassword ? `<div class="row col"><div class="lbl"><div>${tr ? 'Verileri şifrele' : 'Encrypt the data'}${lockInfo.encrypted ? ` · <span class="ok">${tr ? 'Açık' : 'On'}</span>` : ''}</div><div class="d">${tr ? 'Geçmiş, yer imleri, notlar, ayarlar ve Zelvo’nun diğer veri dosyaları şifrenle kilitlenir (AES-256). Bilgisayarı kullanan biri dosyaları açsa da okuyamaz. Zelvo her açılışta şifreyi sorar. Şifre ve kurtarma kodu ikisi birden kaybolursa veriler geri gelmez.' : 'History, bookmarks, notes, settings and Zelvo’s other data files are locked with your password (AES-256). Someone who opens the files cannot read them. Zelvo asks for the password at every start. If both the password and the recovery code are lost, the data cannot be brought back.'}</div><div class="d">${tr ? 'Kapsamadıkları: sitelerin çerez ve önbelleği, çevrimdışı sayfalar, eklediğin arka plan resimleri, indirilen dosyalar.' : 'Not covered: cookies and cache of sites, offline pages, background pictures you added, downloaded files.'}</div></div>
    <form class="lockform" data-form="enc"><input type="password" name="cur" placeholder="${tr ? 'Mevcut şifre' : 'Current password'}" autocomplete="off" /><button class="btn${lockInfo.encrypted ? '' : ' primary'}">${lockInfo.encrypted ? (tr ? 'Şifrelemeyi kaldır' : 'Remove encryption') : (tr ? 'Verileri şifrele' : 'Encrypt the data')}</button><span class="msg">${esc(encMsg)}</span></form></div>` : '';
  return lk + enc;
}

function privacyWidgets(): string {
  const tr = lang === 'tr';
  const date = adStats.updated ? new Date(adStats.updated).toLocaleString(lang) : (tr ? 'henüz indirilmedi (yerleşik kısa liste kullanılıyor)' : 'not downloaded yet (using the built-in short list)');
  const ad = `<div class="row"><div class="lbl"><div>${tr ? 'Filtre listeleri' : 'Filter lists'}</div><div class="d">EasyList: ${adStats.ads.toLocaleString(lang)} · EasyPrivacy: ${adStats.trackers.toLocaleString(lang)} ${tr ? 'kural' : 'rules'} · ${esc(date)}</div></div><div class="ctl"><button class="btn" data-act="ad-refresh">${tr ? 'Şimdi güncelle' : 'Update now'}</button></div></div>`;
  const ft = `<div class="row"><div class="lbl"><div>${tr ? 'Sayfa metni dizini' : 'Page text index'}</div><div class="d">${pageCount.toLocaleString(lang)} ${tr ? 'sayfa dizinlendi. Geçmiş sayfasında “Sayfa içeriğinde ara” ile kullanılır.' : 'pages indexed. Used by “Search page content” on the History page.'}</div></div><div class="ctl"><button class="btn danger" data-act="ft-clear">${tr ? 'Dizini temizle' : 'Clear index'}</button></div></div>`;
  const permRows = perms.length ? perms.map(p => `<div class="perm"><span class="o">${esc(p.origin)}</span><span>${esc(PERM_NAMES[p.permission]?.[tr ? 0 : 1] ?? p.permission)}</span><span class="${p.allow ? 'ok' : 'no'}">${p.allow ? (tr ? 'İzin verildi' : 'Allowed') : (tr ? 'Engellendi' : 'Blocked')}</span><button class="btn ghost" data-act="perm-rm" data-o="${esc(p.origin)}" data-p="${esc(p.permission)}">${icon('close', 14)}</button></div>`).join('') : `<div class="d">${tr ? 'Kayıtlı site izni yok.' : 'No saved site permissions.'}</div>`;
  const pm = `<div class="row col"><div class="lbl"><div>${tr ? 'Site izinleri' : 'Site permissions'}</div></div><div class="perms">${permRows}</div>${perms.length ? `<div><button class="btn danger" data-act="perm-clear">${tr ? 'Tümünü sıfırla' : 'Reset all'}</button></div>` : ''}</div>`;
  const ckRows = cookies.length ? cookies.map(c => `<div class="perm"><span class="o">${esc(c.domain)}</span><span>${c.n} ${tr ? 'çerez' : 'cookies'}</span><button class="btn ghost" data-act="cookie-rm" data-o="${esc(c.domain)}" title="${tr ? 'Çerezleri ve site verisini sil' : 'Delete cookies and site data'}">${icon('trash', 14)}</button></div>`).join('') : `<div class="d">${tr ? 'Çerez yok.' : 'No cookies.'}</div>`;
  const ck = `<div class="row col"><div class="lbl"><div>${tr ? 'Çerezler ve site verileri' : 'Cookies and site data'}</div><div class="d">${tr ? 'Silersen o sitede oturumun kapanır.' : 'Deleting signs you out of that site.'}</div></div><div class="perms" style="max-height:260px;overflow:auto">${ckRows}</div></div>`;
  // D2: sites that ask for the password.
  const sl = `<div class="row col"><div class="lbl"><div>${tr ? 'Şifreli siteler' : 'Locked sites'}</div><div class="d">${lockInfo.hasPassword ? (tr ? 'Bu siteler açılırken Zelvo şifresi sorulur. Zelvo kapanana ya da kilitlenene kadar açık kalır. Listeden çıkarmak da şifre ister.' : 'These sites ask for the Zelvo password. They stay open until Zelvo closes or locks. Removing one asks for the password too.') : (tr ? 'Önce yukarıdan bir Zelvo şifresi belirle.' : 'Set a Zelvo password above first.')}</div></div>
    <div class="perms">${lockedSites.map(s => `<div class="perm"><span class="o">${esc(s)}</span><button class="btn ghost" data-act="locksite-rm" data-o="${esc(s)}">${icon('close', 14)}</button></div>`).join('')}</div>
    <form class="lockform" data-form="site"><input name="site" placeholder="${tr ? 'ornek.com' : 'example.com'}" maxlength="200" /><input type="password" name="pw" placeholder="${tr ? 'Şifre (çıkarmak için)' : 'Password (to remove)'}" autocomplete="off" /><button class="btn primary" ${lockInfo.hasPassword ? '' : 'disabled'}>${tr ? 'Siteyi ekle' : 'Add site'}</button><span class="msg">${esc(siteMsg)}</span></form></div>`;
  return ad + ft + pm + ck + sl;
}

function highlight(text: string, q: string): string {
  const safe = esc(text);
  if (!q) return safe;
  let out = safe;
  for (const w of q.trim().split(/\s+/).filter(Boolean)) {
    const re = new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    out = out.replace(re, '<mark>$1</mark>');
  }
  return out;
}

function control(def: SettingDef): string {
  const v = settings[def.key];
  const k = esc(def.key);
  switch (def.type) {
    case 'boolean':
      return `<label class="switch"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}/><span></span></label>`;
    case 'select':
      return `<select data-k="${k}">${def.options!.map(o => `<option value="${esc(o.value)}" ${o.value === v ? 'selected' : ''}>${esc(o[lang])}</option>`).join('')}</select>`;
    case 'range':
      return `<input type="range" data-k="${k}" min="${def.min}" max="${def.max}" step="${def.step ?? 1}" value="${v}"/><span class="val">${v}${def.unit ?? ''}</span>`;
    case 'number':
      return `<input type="number" data-k="${k}" min="${def.min ?? ''}" max="${def.max ?? ''}" value="${v}"/>`;
    case 'color':
      return `<input type="color" data-k="${k}" value="${esc(String(v))}"/>`;
    case 'date':
      return `<input type="date" data-k="${k}" value="${esc(String(v ?? ''))}"/>`;
    case 'path':
      return `<input type="text" data-k="${k}" value="${esc(String(v))}" readonly placeholder="${esc(L('choose'))}"/><button class="btn" data-act="choose-dir">${icon('folder')} ${esc(L('choose'))}</button>`;
    default:
      return `<input type="text" data-k="${k}" value="${esc(String(v ?? ''))}"/>`;
  }
}

/** The control with the setting's name on it, for screen readers. */
const named = (def: SettingDef): string => control(def).replace(/<(input|select|textarea) /, (_, tag) => `<${tag} aria-label="${esc(def[lang].label)}" `);

function rowHtml(def: SettingDef, q: string): string {
  // These are edited through the gallery widgets instead.
  if (def.key === 'background.builtin' || def.key === 'background.custom') return '';
  const text = def[lang];
  const depOff = !q && ((def.dependsOn && settings[def.dependsOn] === false) || (def.key === 'background.color' && settings['background.source'] !== 'color' && settings['background.source'] !== 'gradient') || ((def.key === 'background.color2' || def.key === 'background.angle') && settings['background.source'] !== 'gradient'));
  return `<div class="row${depOff ? ' hidden-dep' : ''}" data-row="${esc(def.key)}">
    <div class="lbl"><div>${highlight(text.label, q)}</div>${text.desc ? `<div class="d">${highlight(text.desc, q)}</div>` : ''}${def.restart ? `<div class="r">${esc(L('restartNeeded'))}</div>` : ''}</div>
    <div class="ctl">${named(def)}</div></div>`;
}

/** Settings that share one row; in a search every setting has its own row again. */
function groupHtml(g: (typeof SETTING_GROUPS)[number]): string {
  const defs = g.keys.map(k => SETTINGS.find(s => s.key === k)!);
  if (defs[0].dependsOn && settings[defs[0].dependsOn] === false) return '';
  // "Form doldurma: Ad" is just "Ad" below the row's own title.
  const name = (d: SettingDef) => d[lang].label.replace(/^[^:]+:\s*/, '');
  return `<div class="row col"><div class="lbl"><div>${esc(g[lang].label)}</div>${g[lang].desc ? `<div class="d">${esc(g[lang].desc)}</div>` : ''}</div><div class="grp">${defs.map(d => d.type === 'boolean'
    ? `<label class="ck" data-row="${esc(d.key)}"><input type="checkbox" data-k="${esc(d.key)}" ${settings[d.key] ? 'checked' : ''}/> ${esc(name(d))}</label>`
    : `<label class="fl" data-row="${esc(d.key)}"><span>${esc(name(d))}</span>${named(d)}</label>`).join('')}</div></div>`;
}

function backgroundWidgets(): string {
  if (settings['background.enabled'] === false) return '';
  const src = settings['background.source'];
  let html = `<div class="row block"><div class="preview" id="bg-preview"><div class="bg-img"></div><div class="bg-dim"></div><div class="bar"></div><div class="pill"></div></div></div>`;
  if (src === 'builtin') {
    html += `<div class="row block"><div>${esc(L('choose'))}</div><div class="gallery">${builtin.map(b =>
      `<div class="thumb${settings['background.builtin'] === b.id ? ' sel' : ''}" data-builtin="${esc(b.id)}" style="background-image:url('${esc(b.url)}')" title="${esc(b.id)}"></div>`).join('')}</div></div>`;
  } else if (src === 'custom') {
    html += `<div class="row block"><div>${esc(L('addPhotos').replace('…', ''))}</div><div class="gallery">${custom.map(c =>
      `<div class="thumb${settings['background.custom'] === c.id ? ' sel' : ''}" data-custom="${esc(c.id)}" style="background-image:url('${esc(c.url)}')"><button class="icon-btn rm" data-rm="${esc(c.id)}">${icon('trash', 14)}</button></div>`).join('')}
      <div class="thumb add" data-act="add-bg">${icon('plus', 22)}</div></div></div>`;
  }
  return html;
}

function aboutSection(): string {
  const st = update.state;
  const tr = lang === 'tr';
  const msg: Record<UpdateStatus['state'], string> = {
    idle: '', dev: tr ? 'Geliştirme sürümü: güncelleme kapalı.' : 'Development build: updates disabled.',
    checking: tr ? 'Denetleniyor…' : 'Checking…', available: (tr ? 'Yeni sürüm bulundu: ' : 'New version: ') + (update.version ?? ''),
    'not-available': tr ? 'Zelvo güncel.' : 'Zelvo is up to date.', downloading: (tr ? 'İndiriliyor… %' : 'Downloading… ') + (update.percent ?? 0) + (tr ? '' : '%'),
    downloaded: tr ? 'Güncelleme hazır.' : 'Update ready.', error: (tr ? 'Hata: ' : 'Error: ') + (update.message ?? ''),
  };
  const btn = st === 'downloaded' ? `<button class="btn primary" data-act="install">${esc(L('updateReady'))}</button>`
    : st === 'available' ? `<button class="btn primary" data-act="download">${tr ? 'İndir' : 'Download'}</button>`
    : `<button class="btn" data-act="check">${icon('refresh')} ${esc(L('checkUpdates'))}</button>`;
  return `<div class="row about"><img src="zelvo://assets/logo/zelvo.svg" alt=""/><div style="flex:1"><div style="font-size:18px;font-weight:650">Zelvo ${esc(String(info.version ?? ''))}</div>
    <div class="v">Electron ${esc(String(info.electron ?? ''))} · Chromium ${esc(String(info.chrome ?? ''))} · Node ${esc(String(info.node ?? ''))} · ${esc(String(info.platform ?? ''))}</div>
    <div class="v">${esc(msg[st])}</div></div>${btn}</div>`;
}

let showDetail = localStorage.getItem('zelvo.settingsDetail') === '1';

function render(): void {
  const q = qInput.value.trim();
  $('#cats').innerHTML = CATEGORIES.map(c => `<button class="cat${!q && c.id === activeCat ? ' active' : ''}" data-cat="${c.id}">${icon(c.icon, 18)}<span>${esc(c[lang])}</span></button>`).join('');
  const matches = searchSettings(q, lang);
  const cats = q ? CATEGORIES.filter(c => matches.some(m => m.category === c.id)) : CATEGORIES.filter(c => c.id === activeCat);
  if (!cats.length) {
    main.innerHTML = `<div class="no-results">${esc(L('noResults'))}</div>`;
    return;
  }
  main.innerHTML = cats.map(c => {
    const all = matches.filter(m => m.category === c.id);
    const shown = q || showDetail ? all : all.filter(d => !DETAIL_KEYS.has(d.key));
    const hiddenCount = all.length - shown.length;
    const rows = shown.map(d => {
      const group = q ? undefined : SETTING_GROUPS.find(g => g.keys.includes(d.key));
      if (group) return group.keys[0] === d.key ? groupHtml(group) : '';
      return rowHtml(d, q) + (d.key === 'privacy.lockEnabled' ? passwordWidget() : '');
    }).join('') + (!q && showDetail && all.some(d => DETAIL_KEYS.has(d.key)) ? `<div class="row"><div class="lbl"></div><div class="ctl"><button class="btn" data-act="detail">${lang === 'tr' ? 'Ayrıntıları gizle' : 'Hide details'}</button></div></div>` : '') + (hiddenCount ? `<div class="row"><div class="lbl"><div class="d">${lang === 'tr' ? `${hiddenCount} ayrıntılı ayar gizli.` : `${hiddenCount} detailed settings are hidden.`}</div></div><div class="ctl"><button class="btn" data-act="detail">${lang === 'tr' ? 'Ayrıntıları göster' : 'Show details'}</button></div></div>` : '');
    const extra = !q && c.id === 'background' ? backgroundWidgets() : '';
    const about = !q && c.id === 'updates' ? aboutSection() : '';
    const priv = !q && c.id === 'privacy' ? privacyWidgets() : !q && c.id === 'data' ? dataWidgets() : !q && c.id === 'input' ? inputWidgets() + menuWidgets() : !q && c.id === 'advanced' ? advancedWidgets() : !q && c.id === 'general' ? defaultWidgets() : !q && c.id === 'search' ? setWidgets() : !q && c.id === 'tools' ? extWidgets() + hiddenWidgets() : '';
    const sitesW = !q && c.id === 'appearance' ? siteWidgets() + cssWidgets() : '';
    const themeIO = !q && c.id === 'appearance' ? presetWidgets() + `<div class="row"><div class="lbl"><div>${esc(L('exportTheme'))} / ${esc(L('importTheme'))}</div><div class="d">${lang === 'tr' ? 'Görünüm ve arka plan ayarları (kendi görselin dahil) tek dosyada.' : 'Appearance and background settings (including your own image) in one file.'}</div></div><div class="ctl"><button class="btn" data-act="theme-export">${esc(L('exportTheme'))}</button><button class="btn" data-act="theme-import">${esc(L('importTheme'))}</button></div></div>` : '';
    const reset = !q ? `<div style="margin-top:12px;text-align:right"><button class="btn ghost" data-act="reset-cat" data-cat="${c.id}">${esc(L('resetDefaults'))}</button></div>` : '';
    return `<section class="section"><h2>${icon(c.icon, 20)} ${esc(c[lang])}</h2><div class="card">${about}${rows}${extra}${sitesW}${themeIO}${priv}</div>${reset}</section>`;
  }).join('');
  const preview = document.getElementById('bg-preview');
  if (preview) applyBackground(preview, settings);
  if (focusKey) {
    const row = main.querySelector<HTMLElement>(`[data-row="${CSS.escape(focusKey)}"]`);
    focusKey = '';
    if (row) {
      row.scrollIntoView({ block: 'center' });
      row.classList.add('flash');
    }
  }
}

window.addEventListener('hashchange', () => {
  activeCat = (location.hash.slice(1).split('/')[0] as CategoryId) || 'general';
  focusKey = decodeURIComponent(location.hash.split('/')[1] ?? '');
  qInput.value = '';
  render();
});

main.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  if (form.dataset.form === 'prof') {
    const name = String(new FormData(form).get('name') ?? '').trim();
    await api.invoke('profiles.create', name);
    await loadData();
    return render();
  }
  if (form.dataset.form === 'site') {
    const ok = await api.invoke<boolean>('sitelock.add', String(new FormData(form).get('site') ?? ''));
    siteMsg = ok ? '' : lang === 'tr' ? 'Geçerli bir site adresi yaz.' : 'Enter a valid site address.';
    await loadPrivacy();
    return render();
  }
  if (form.dataset.form === 'enc') {
    const r = await api.invoke<{ ok: boolean; wait?: number; error?: string; code?: string }>(lockInfo.encrypted ? 'lock.decrypt' : 'lock.encrypt', String(new FormData(form).get('cur') ?? ''));
    const t = (a: string, b: string) => (lang === 'tr' ? a : b);
    if (r.code) lockCode = r.code;
    encMsg = r.ok ? (r.code ? t('Şifrelendi. Yeni kurtarma kodun yukarıda; eskisi artık geçmez.', 'Encrypted. Your new recovery code is above; the old one no longer works.') : t('Şifreleme kaldırıldı.', 'Encryption removed.'))
      : r.error === 'short8' ? t('Şifreleme için şifren en az 8 karakter olmalı. Önce yukarıdan değiştir.', 'Encryption needs a password of at least 8 characters. Change it above first.')
      : r.error === 'write' ? t('Dosyalar yazılamadı; hiçbir şey değişmedi.', 'The files could not be written; nothing was changed.')
      : r.wait ? t(`Çok fazla deneme. ${r.wait} sn bekle.`, `Too many attempts. Wait ${r.wait} s.`) : t('Şifre yanlış.', 'Wrong password.');
    await loadPrivacy();
    return render();
  }
  if (form.dataset.form !== 'lock') return;
  const fd = new FormData(form);
  const tr = lang === 'tr';
  const next = String(fd.get('next') ?? '');
  if (next !== String(fd.get('again') ?? '')) lockMsg = tr ? 'Yeni şifreler aynı değil.' : 'New passwords do not match.';
  else {
    const r = await api.invoke<{ ok: boolean; error?: string; code?: string }>('lock.setPassword', String(fd.get('cur') ?? ''), next);
    lockCode = r.code ?? (r.ok ? '' : lockCode);
    lockMsg = r.ok ? (next ? (tr ? 'Şifre kaydedildi.' : 'Password saved.') : (tr ? 'Kilit kaldırıldı.' : 'Lock removed.'))
      : r.error === 'wrong' ? (tr ? 'Mevcut şifre yanlış.' : 'Current password is wrong.') : r.error === 'short8' ? (tr ? 'Veriler şifreliyken şifre en az 8 karakter olmalı.' : 'With encrypted data the password needs at least 8 characters.') : r.error === 'write' ? (tr ? 'Dosyalar yazılamadı; hiçbir şey değişmedi.' : 'The files could not be written; nothing was changed.') : (tr ? 'Şifre en az 4 karakter olmalı.' : 'Use at least 4 characters.');
    if (r.ok && next && !settings['privacy.lockEnabled']) await api.invoke('settings.set', 'privacy.lockEnabled', true);
  }
  await loadPrivacy();
  render();
});

// ---- interactions -----------------------------------------------------------
main.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  const key = el.dataset.k;
  if (!key) return;
  const def = SETTINGS.find(s => s.key === key)!;
  if (def.type === 'range') {
    el.nextElementSibling!.textContent = el.value + (def.unit ?? '');
    api.invoke('settings.set', key, Number(el.value));
  } else if (def.type === 'color') api.invoke('settings.set', key, el.value);
});
main.addEventListener('change', e => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.menu) {
    const off = new Set(String(settings['menu.hidden'] || '').split(',').filter(Boolean));
    if (el.checked) off.delete(el.dataset.menu);
    else off.add(el.dataset.menu);
    api.invoke('settings.set', 'menu.hidden', [...off].join(','));
    return;
  }
  const key = el.dataset.k;
  if (!key) return;
  const def = SETTINGS.find(s => s.key === key)!;
  if (key === 'privacy.lockEnabled' && el.checked && !lockInfo.hasPassword) {
    // The switch alone does nothing without a password: say so and put the cursor where it is typed.
    lockMsg = lang === 'tr' ? 'Kilidin çalışması için şifreni yazıp Kaydet’e bas.' : 'Type a password and press Save for the lock to work.';
    setTimeout(() => main.querySelector<HTMLInputElement>('[data-form="lock"] input[name="next"]')?.focus(), 200);
  }
  if (def.type === 'boolean') api.invoke('settings.set', key, el.checked);
  else if (def.type === 'select' || def.type === 'text' || def.type === 'date') api.invoke('settings.set', key, el.value);
  else if (def.type === 'number') api.invoke('settings.set', key, Number(el.value));
});
main.addEventListener('click', async e => {
  const t = e.target as HTMLElement;
  const rm = t.closest<HTMLElement>('[data-rm]');
  if (rm) {
    e.stopPropagation();
    await api.invoke('bg.remove', rm.dataset.rm);
    custom = await api.invoke<Img[]>('bg.custom');
    return render();
  }
  const b = t.closest<HTMLElement>('[data-builtin]');
  if (b) return void api.invoke('settings.set', 'background.builtin', b.dataset.builtin);
  const c = t.closest<HTMLElement>('[data-custom]');
  if (c) return void api.invoke('settings.set', 'background.custom', c.dataset.custom);
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'add-bg') {
    await api.invoke('bg.add');
    custom = await api.invoke<Img[]>('bg.custom');
    render();
  } else if (act === 'report') api.invoke('app.report');
  else if (act === 'choose-dir') api.invoke('downloads.chooseDir');
  else if (act === 'check') api.invoke('update.check');
  else if (act === 'detail') {
    showDetail = !showDetail;
    localStorage.setItem('zelvo.settingsDetail', showDetail ? '1' : '0');
    render();
  }
  else if (act === 'theme-export') api.invoke('theme.export');
  else if (act === 'ad-refresh') {
    (t.closest('button') as HTMLButtonElement).disabled = true;
    await api.invoke('adblock.refresh');
    await loadPrivacy();
    render();
  } else if (act === 'ft-clear') {
    await api.invoke('fulltext.clear');
    await loadPrivacy();
    render();
  } else if (act === 'perm-rm') {
    const b = t.closest<HTMLElement>('[data-o]')!;
    await api.invoke('permissions.remove', b.dataset.o, b.dataset.p);
  } else if (act === 'perm-clear') api.invoke('permissions.clear');
  else if (act === 'preset') {
    const p = PRESETS[Number(t.closest<HTMLElement>('[data-o]')!.dataset.o)];
    await api.invoke('settings.set', 'appearance.theme', p[2]);
    await api.invoke('settings.set', 'appearance.accent', p[3]);
    await api.invoke('settings.set', 'appearance.roundedCorners', p[4]);
  } else if (act === 'css-save') {
    cssHost = document.querySelector<HTMLInputElement>('#css-host')!.value;
    await api.invoke('sites.setCss', cssHost, document.querySelector<HTMLTextAreaElement>('#css-text')!.value);
    sitePrefsList = await api.invoke('sites.list');
    render();
  } else if (act === 'css-edit') {
    cssHost = t.closest<HTMLElement>('[data-o]')!.dataset.o!;
    render();
  } else if (act === 'set-save') {
    const name = document.querySelector<HTMLInputElement>('#set-name')!.value;
    await api.invoke('settings.set', 'search.sets', saveSet(settings['search.sets'], name, settings));
  } else if (act === 'set-rm' || act === 'set-apply') {
    const name = t.closest<HTMLElement>('[data-o]')!.dataset.o!;
    if (act === 'set-rm') await api.invoke('settings.set', 'search.sets', removeSet(settings['search.sets'], name));
    else {
      const set = parseSets(settings['search.sets']).find(x => x.name === name);
      for (const k of SET_KEYS) await api.invoke('settings.set', k, set?.values[k]);
    }
  } else if (act === 'cookie-rm') {
    await api.invoke('cookies.remove', t.closest<HTMLElement>('[data-o]')!.dataset.o);
    cookies = await api.invoke('cookies.list');
    render();
  }
  else if (act === 'locksite-rm') {
    const pw = main.querySelector<HTMLInputElement>('[data-form="site"] input[name="pw"]')?.value ?? '';
    const r = await api.invoke<{ ok: boolean; wait?: number }>('sitelock.remove', t.closest<HTMLElement>('[data-o]')!.dataset.o, pw);
    siteMsg = r.ok ? '' : r.wait ? (lang === 'tr' ? `Çok fazla deneme. ${r.wait} sn bekle.` : `Too many attempts. Wait ${r.wait} s.`) : lang === 'tr' ? 'Çıkarmak için aşağıdaki kutuya doğru şifreyi yaz.' : 'Type the right password below to remove it.';
    await loadPrivacy();
    render();
  } else if (act === 'lock-now') api.invoke('lock.now');
  else if (act === 'logs-open') api.invoke('logs.open');
  else if (act === 'logs-export') api.invoke('logs.export');
  else if (act === 'make-default') api.invoke('default.make');
  else if (act === 'ext-add') {
    const r = await api.invoke<{ ok: boolean; error?: string }>('ext.install');
    extMsg = r.error ? (lang === 'tr' ? 'Bu klasörde geçerli bir eklenti yok.' : 'No valid extension in that folder.') : '';
    exts = await api.invoke('ext.list');
    render();
  } else if (act === 'ext-rm') {
    await api.invoke('ext.remove', t.closest<HTMLElement>('[data-o]')!.dataset.o);
    exts = await api.invoke('ext.list');
    render();
  } else if (act === 'hidden-rm') {
    await api.invoke('hidden.remove', t.closest<HTMLElement>('[data-o]')!.dataset.o);
    hiddenList = await api.invoke('hidden.list');
    render();
  } else if (act === 'site-rm') {
    await api.invoke('sites.remove', t.closest<HTMLElement>('[data-o]')!.dataset.o);
    sitePrefsList = await api.invoke('sites.list');
    render();
  } else if (act === 'key-rec') {
    recording = t.closest<HTMLElement>('[data-a]')!.dataset.a!;
    await api.invoke('keymap.record', true);
    render();
  } else if (act === 'key-reset') {
    await api.invoke('keymap.reset', t.closest<HTMLElement>('[data-a]')!.dataset.a);
    await loadKeymap();
    render();
  } else if (act === 'key-resetall') {
    await api.invoke('keymap.resetAll');
    await loadKeymap();
    render();
  } else if (act === 'prof-open') api.invoke('profiles.open', t.closest<HTMLElement>('[data-id]')!.dataset.id);
  else if (act === 'prof-rm') {
    if (await api.invoke<boolean>('profiles.remove', t.closest<HTMLElement>('[data-id]')!.dataset.id)) await loadData();
    render();
  } else if (act === 'imp-run') {
    const id = t.closest<HTMLElement>('[data-id]')!.dataset.id!;
    const pick = (w: string) => main.querySelector<HTMLInputElement>(`[data-imp="${w}"][data-id="${CSS.escape(id)}"]`)?.checked ?? false;
    (t.closest('button') as HTMLButtonElement).disabled = true;
    const r = await api.invoke<{ bookmarks: number; history: number; error?: string }>('import.run', id, { bookmarks: pick('bookmarks'), history: pick('history') });
    const tr = lang === 'tr';
    dataMsg.imp = (tr ? `${r.bookmarks} yer imi ve ${r.history} geçmiş kaydı aktarıldı.` : `Imported ${r.bookmarks} bookmarks and ${r.history} history entries.`) + (r.error ? (tr ? ' Bazı veriler okunamadı; tarayıcıyı kapatıp yeniden deneyin.' : ' Some data could not be read; close that browser and try again.') : '');
    render();
  } else if (act === 'bm-import') {
    const n = await api.invoke<number>('bookmarks.importHtml');
    if (n >= 0) dataMsg.html = lang === 'tr' ? `${n} yer imi eklendi.` : `${n} bookmarks added.`;
    render();
  } else if (act === 'bm-export') {
    if (await api.invoke<boolean>('bookmarks.exportHtml')) dataMsg.html = lang === 'tr' ? 'Kaydedildi.' : 'Saved.';
    render();
  } else if (act === 'bk-export') {
    const files = [...main.querySelectorAll<HTMLInputElement>('[data-bk]')].filter(x => x.checked).map(x => x.dataset.bk);
    if (await api.invoke<boolean>('backup.export', files)) dataMsg.bk = lang === 'tr' ? 'Yedek kaydedildi.' : 'Backup saved.';
    render();
  } else if (act === 'bk-import') {
    const r = await api.invoke<{ ok: boolean; error?: string }>('backup.import');
    if (r.error) dataMsg.bk = lang === 'tr' ? 'Bu dosya bir Zelvo yedeği değil.' : 'This file is not a Zelvo backup.';
    render();
  }
  else if (act === 'theme-import') api.invoke('theme.import');
  else if (act === 'download') api.invoke('update.download');
  else if (act === 'install') api.invoke('update.install');
  else if (act === 'reset-cat') {
    const cat = t.closest<HTMLElement>('[data-cat]')!.dataset.cat;
    for (const s of SETTINGS.filter(x => x.category === cat)) await api.invoke('settings.reset', s.key);
  }
});
$('#cats').addEventListener('click', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('[data-cat]');
  if (!c) return;
  activeCat = c.dataset.cat as CategoryId;
  history.replaceState(null, '', '#' + activeCat);
  qInput.value = '';
  render();
  main.scrollTop = 0;
});
qInput.addEventListener('input', render);

// Re-render on outside changes, but keep focus/scroll stable while dragging sliders.
let pending = false;
onSettings(() => {
  if (document.activeElement && (document.activeElement as HTMLElement).matches('input[type=range], input[type=color]')) {
    const preview = document.getElementById('bg-preview');
    if (preview) applyBackground(preview, settings);
    pending = true;
    return;
  }
  const top = main.scrollTop;
  render();
  main.scrollTop = top;
});
document.addEventListener('pointerup', () => {
  if (pending) {
    pending = false;
    const top = main.scrollTop;
    render();
    main.scrollTop = top;
  }
});
onEvent(async (name, payload) => {
  if (name === 'permissions') {
    await loadPrivacy();
    if (activeCat === 'privacy') render();
  }
  if (name === 'update') {
    update = payload as UpdateStatus;
    if (activeCat === 'updates') render();
  }
});

(async () => {
  await boot();
  [builtin, custom, update, info] = await Promise.all([
    api.invoke<Img[]>('bg.builtin'), api.invoke<Img[]>('bg.custom'), api.invoke<UpdateStatus>('update.status'), api.invoke<Record<string, string>>('app.info'),
  ]);
  await loadPrivacy();
  await loadData();
  await loadKeymap();
  sitePrefsList = await api.invoke('sites.list');
  isDefault = await api.invoke<boolean>('default.status');
  hiddenList = await api.invoke('hidden.list');
  exts = await api.invoke('ext.list');
  cookies = await api.invoke('cookies.list');
  document.title = L('settings');
  render();
})();

main.addEventListener('change', async e => {
  const inp = (e.target as HTMLElement).closest<HTMLInputElement>('input.pname');
  if (!inp) return;
  await api.invoke('profiles.rename', inp.dataset.pid, inp.value);
  await loadData();
});

main.addEventListener('change', async e => {
  const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-gest]');
  if (!sel) return;
  await api.invoke('keymap.setGesture', sel.dataset.gest, sel.value);
  await loadKeymap();
});

const KEY_NAMES: Record<string, string> = { '+': 'Plus', '-': 'Minus', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ' ': 'Space' };
window.addEventListener('keydown', async e => {
  if (!recording) return;
  e.preventDefault();
  e.stopPropagation();
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
  const action = recording;
  recording = '';
  await api.invoke('keymap.record', false);
  if (e.key !== 'Escape') {
    let key = KEY_NAMES[e.key] ?? e.key;
    if (key.length === 1) key = key.toUpperCase();
    const acc = [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key].filter(Boolean).join('+');
    const plain = !e.ctrlKey && !e.altKey && !/^F\d{1,2}$/.test(key);
    if (e.key === 'Delete' || e.key === 'Backspace') await api.invoke('keymap.set', action, []);
    else if (!plain) await api.invoke('keymap.set', action, [acc]);
  }
  await loadKeymap();
  render();
}, true);
window.addEventListener('blur', () => {
  if (recording) {
    recording = '';
    api.invoke('keymap.record', false);
    render();
  }
});

// The default browser choice is made in Windows settings, so look again when the user comes back.
window.addEventListener('focus', async () => {
  isDefault = await api.invoke<boolean>('default.status');
  if (activeCat === 'general') render();
});

main.addEventListener('change', async e => {
  const box = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-ext]');
  if (!box) return;
  await api.invoke('ext.toggle', box.dataset.ext, box.checked);
  exts = await api.invoke('ext.list');
});
