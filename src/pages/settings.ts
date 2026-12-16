import { api, boot, onSettings, onEvent, settings, lang, L, esc, $ } from './common';
import { applyBackground } from '../shared/background';
import { icon } from '../shared/icons';
import { CATEGORIES, SETTINGS, searchSettings, type CategoryId, type SettingDef } from '../shared/settings';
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
let lockInfo = { hasPassword: false, active: false };
let adStats = { ads: 0, trackers: 0, updated: 0 };
let pageCount = 0;
let lockMsg = '';

async function loadPrivacy(): Promise<void> {
  [perms, lockInfo, adStats, pageCount] = await Promise.all([
    api.invoke<Perm[]>('permissions.list'), api.invoke<typeof lockInfo>('lock.status'),
    api.invoke<typeof adStats>('adblock.stats'), api.invoke<number>('fulltext.count'),
  ]);
}

const PERM_NAMES: Record<string, [string, string]> = {
  media: ['Kamera / mikrofon', 'Camera / microphone'], geolocation: ['Konum', 'Location'], notifications: ['Bildirimler', 'Notifications'],
  'clipboard-read': ['Pano', 'Clipboard'], midi: ['MIDI', 'MIDI'], midiSysex: ['MIDI', 'MIDI'], 'display-capture': ['Ekran paylaşımı', 'Screen sharing'], 'idle-detection': ['Boşta algılama', 'Idle detection'],
};

function privacyWidgets(): string {
  const tr = lang === 'tr';
  const date = adStats.updated ? new Date(adStats.updated).toLocaleString(lang) : (tr ? 'henüz indirilmedi (yerleşik kısa liste kullanılıyor)' : 'not downloaded yet (using the built-in short list)');
  const ad = `<div class="row"><div class="lbl"><div>${tr ? 'Filtre listeleri' : 'Filter lists'}</div><div class="d">EasyList: ${adStats.ads.toLocaleString(lang)} · EasyPrivacy: ${adStats.trackers.toLocaleString(lang)} ${tr ? 'kural' : 'rules'} · ${esc(date)}</div></div><div class="ctl"><button class="btn" data-act="ad-refresh">${tr ? 'Şimdi güncelle' : 'Update now'}</button></div></div>`;
  const ft = `<div class="row"><div class="lbl"><div>${tr ? 'Sayfa metni dizini' : 'Page text index'}</div><div class="d">${pageCount.toLocaleString(lang)} ${tr ? 'sayfa dizinlendi. Geçmiş sayfasında “Sayfa içeriğinde ara” ile kullanılır.' : 'pages indexed. Used by “Search page content” on the History page.'}</div></div><div class="ctl"><button class="btn danger" data-act="ft-clear">${tr ? 'Dizini temizle' : 'Clear index'}</button></div></div>`;
  const permRows = perms.length ? perms.map(p => `<div class="perm"><span class="o">${esc(p.origin)}</span><span>${esc(PERM_NAMES[p.permission]?.[tr ? 0 : 1] ?? p.permission)}</span><span class="${p.allow ? 'ok' : 'no'}">${p.allow ? (tr ? 'İzin verildi' : 'Allowed') : (tr ? 'Engellendi' : 'Blocked')}</span><button class="btn ghost" data-act="perm-rm" data-o="${esc(p.origin)}" data-p="${esc(p.permission)}">${icon('close', 14)}</button></div>`).join('') : `<div class="d">${tr ? 'Kayıtlı site izni yok.' : 'No saved site permissions.'}</div>`;
  const pm = `<div class="row col"><div class="lbl"><div>${tr ? 'Site izinleri' : 'Site permissions'}</div></div><div class="perms">${permRows}</div>${perms.length ? `<div><button class="btn danger" data-act="perm-clear">${tr ? 'Tümünü sıfırla' : 'Reset all'}</button></div>` : ''}</div>`;
  const lk = `<div class="row col"><div class="lbl"><div>${tr ? 'Kilit ekranı şifresi' : 'Lock screen password'}</div><div class="d">${lockInfo.hasPassword ? (tr ? 'Şifre belirlendi. Değiştirmek için önce mevcut şifreyi girin; yeni şifreyi boş bırakırsanız kilit kaldırılır.' : 'A password is set. Enter the current one to change it; leave the new one empty to remove the lock.') : (tr ? 'Kilit ekranını kullanmak için bir şifre belirleyin (en az 4 karakter). Şifre değil, yalnızca tuzlanmış scrypt özeti saklanır.' : 'Set a password to use the lock screen (at least 4 characters). Only a salted scrypt hash is stored.')}</div></div>
    <form class="lockform" data-form="lock">${lockInfo.hasPassword ? `<input type="password" name="cur" placeholder="${tr ? 'Mevcut şifre' : 'Current password'}" autocomplete="off" />` : ''}<input type="password" name="next" placeholder="${tr ? 'Yeni şifre' : 'New password'}" autocomplete="off" /><input type="password" name="again" placeholder="${tr ? 'Yeni şifre (tekrar)' : 'Repeat new password'}" autocomplete="off" /><button class="btn primary">${tr ? 'Kaydet' : 'Save'}</button>${lockInfo.active ? `<button type="button" class="btn" data-act="lock-now">${tr ? 'Şimdi kilitle' : 'Lock now'}</button>` : ''}<span class="msg">${esc(lockMsg)}</span></form></div>`;
  return ad + ft + pm + lk;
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
    case 'path':
      return `<input type="text" data-k="${k}" value="${esc(String(v))}" readonly placeholder="${esc(L('choose'))}"/><button class="btn" data-act="choose-dir">${icon('folder')} ${esc(L('choose'))}</button>`;
    default:
      return `<input type="text" data-k="${k}" value="${esc(String(v ?? ''))}"/>`;
  }
}

function rowHtml(def: SettingDef, q: string): string {
  // These are edited through the gallery widgets instead.
  if (def.key === 'background.builtin' || def.key === 'background.custom') return '';
  const text = def[lang];
  const depOff = !q && ((def.dependsOn && settings[def.dependsOn] === false) || (def.key === 'background.color' && settings['background.source'] !== 'color'));
  return `<div class="row${depOff ? ' hidden-dep' : ''}" data-row="${esc(def.key)}">
    <div class="lbl"><div>${highlight(text.label, q)}</div>${text.desc ? `<div class="d">${highlight(text.desc, q)}</div>` : ''}${def.restart ? `<div class="r">${esc(L('restartNeeded'))}</div>` : ''}</div>
    <div class="ctl">${control(def)}</div></div>`;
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
    const rows = matches.filter(m => m.category === c.id).map(d => rowHtml(d, q)).join('');
    const extra = !q && c.id === 'background' ? backgroundWidgets() : '';
    const about = !q && c.id === 'updates' ? aboutSection() : '';
    const priv = !q && c.id === 'privacy' ? privacyWidgets() : '';
    const themeIO = !q && c.id === 'appearance' ? `<div class="row"><div class="lbl"><div>${esc(L('exportTheme'))} / ${esc(L('importTheme'))}</div><div class="d">${lang === 'tr' ? 'Görünüm ve arka plan ayarları (kendi görselin dahil) tek dosyada.' : 'Appearance and background settings (including your own image) in one file.'}</div></div><div class="ctl"><button class="btn" data-act="theme-export">${esc(L('exportTheme'))}</button><button class="btn" data-act="theme-import">${esc(L('importTheme'))}</button></div></div>` : '';
    const reset = !q ? `<div style="margin-top:12px;text-align:right"><button class="btn ghost" data-act="reset-cat" data-cat="${c.id}">${esc(L('resetDefaults'))}</button></div>` : '';
    return `<section class="section"><h2>${icon(c.icon, 20)} ${esc(c[lang])}</h2><div class="card">${about}${rows}${extra}${themeIO}${priv}</div>${reset}</section>`;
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
  if (form.dataset.form !== 'lock') return;
  const fd = new FormData(form);
  const tr = lang === 'tr';
  const next = String(fd.get('next') ?? '');
  if (next !== String(fd.get('again') ?? '')) lockMsg = tr ? 'Yeni şifreler aynı değil.' : 'New passwords do not match.';
  else {
    const r = await api.invoke<{ ok: boolean; error?: string }>('lock.setPassword', String(fd.get('cur') ?? ''), next);
    lockMsg = r.ok ? (next ? (tr ? 'Şifre kaydedildi.' : 'Password saved.') : (tr ? 'Kilit kaldırıldı.' : 'Lock removed.'))
      : r.error === 'wrong' ? (tr ? 'Mevcut şifre yanlış.' : 'Current password is wrong.') : (tr ? 'Şifre en az 4 karakter olmalı.' : 'Use at least 4 characters.');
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
  const key = el.dataset.k;
  if (!key) return;
  const def = SETTINGS.find(s => s.key === key)!;
  if (def.type === 'boolean') api.invoke('settings.set', key, el.checked);
  else if (def.type === 'select' || def.type === 'text') api.invoke('settings.set', key, el.value);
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
  } else if (act === 'choose-dir') api.invoke('downloads.chooseDir');
  else if (act === 'check') api.invoke('update.check');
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
  else if (act === 'lock-now') api.invoke('lock.now');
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
  document.title = L('settings');
  render();
})();
